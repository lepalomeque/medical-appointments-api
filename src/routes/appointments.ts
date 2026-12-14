import { Router } from 'express';
import { z } from 'zod';
import { Db } from '../db';
import { HttpError, notFound } from '../errors';
import { requireRole } from '../middleware/auth';

const createSchema = z.object({
  patientId: z.number().int().positive(),
  doctorId: z.number().int().positive(),
  startsAt: z.string().datetime({ offset: true }),
  durationMinutes: z.number().int().min(10).max(120).default(30),
  reason: z.string().min(3).max(500),
});

const statusSchema = z.object({ status: z.enum(['completed', 'cancelled']) });

const columns = `a.id, a.patient_id AS "patientId", p.first_name || ' ' || p.last_name AS "patientName",
  a.doctor_id AS "doctorId", d.full_name AS "doctorName", a.starts_at AS "startsAt",
  a.duration_minutes AS "durationMinutes", a.reason, a.status`;
const from = `FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN doctors d ON d.id = a.doctor_id`;

const MAX_DURATION_MS = 120 * 60_000;

export function appointmentsRouter(db: Db): Router {
  const router = Router();

  // Filtros opcionales: ?doctorId=1&patientId=2&date=2026-12-20&status=scheduled
  router.get('/', async (req, res) => {
    const where: string[] = [];
    const params: unknown[] = [];
    const add = (sql: string, value: unknown) => {
      params.push(value);
      where.push(sql.replace('?', `$${params.length}`));
    };

    if (req.user!.role === 'doctor') add('d.user_id = ?', req.user!.id); // un médico solo ve su agenda
    if (req.query.doctorId) add('a.doctor_id = ?', Number(req.query.doctorId));
    if (req.query.patientId) add('a.patient_id = ?', Number(req.query.patientId));
    if (req.query.status) add('a.status = ?', String(req.query.status));
    if (req.query.date) {
      const day = z.string().date().parse(req.query.date);
      const dayStart = new Date(`${day}T00:00:00Z`);
      add('a.starts_at >= ?', dayStart);
      add('a.starts_at < ?', new Date(dayStart.getTime() + 86_400_000));
    }
    // Rango con zona horaria, p. ej. el día local del cliente: from=...T00:00:00-05:00
    if (req.query.from) add('a.starts_at >= ?', new Date(z.string().datetime({ offset: true }).parse(req.query.from)));
    if (req.query.to) add('a.starts_at < ?', new Date(z.string().datetime({ offset: true }).parse(req.query.to)));

    const sql = `SELECT ${columns} ${from} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY a.starts_at`;
    const { rows } = await db.query(sql, params);
    res.json(rows);
  });

  router.post('/', requireRole('admin', 'receptionist'), async (req, res) => {
    const a = createSchema.parse(req.body);
    const start = new Date(a.startsAt);
    if (start.getTime() < Date.now()) throw new HttpError(422, 'No se puede agendar una cita en el pasado');
    const end = new Date(start.getTime() + a.durationMinutes * 60_000);

    const [patient, doctor] = await Promise.all([
      db.query('SELECT id FROM patients WHERE id = $1', [a.patientId]),
      db.query('SELECT id FROM doctors WHERE id = $1 AND active = true', [a.doctorId]),
    ]);
    if (!patient.rows[0]) throw notFound('Paciente');
    if (!doctor.rows[0]) throw notFound('Médico');

    // Busca citas del médico que se solapen con el nuevo horario
    const { rows: nearby } = await db.query<{ starts_at: Date; duration_minutes: number }>(
      `SELECT starts_at, duration_minutes FROM appointments
       WHERE doctor_id = $1 AND status = 'scheduled' AND starts_at > $2 AND starts_at < $3`,
      [a.doctorId, new Date(start.getTime() - MAX_DURATION_MS), end],
    );
    const overlaps = nearby.some((n) => {
      const nStart = new Date(n.starts_at).getTime();
      return nStart < end.getTime() && nStart + n.duration_minutes * 60_000 > start.getTime();
    });
    if (overlaps) throw new HttpError(409, 'El médico ya tiene una cita en ese horario');

    const { rows } = await db.query(
      `INSERT INTO appointments (patient_id, doctor_id, starts_at, duration_minutes, reason, created_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [a.patientId, a.doctorId, start, a.durationMinutes, a.reason, req.user!.id],
    );
    const created = await db.query(`SELECT ${columns} ${from} WHERE a.id = $1`, [rows[0].id]);
    res.status(201).json(created.rows[0]);
  });

  router.patch('/:id/status', async (req, res) => {
    const { status } = statusSchema.parse(req.body);
    const id = Number(req.params.id);
    const { rows } = await db.query<{ status: string; doctor_user_id: number | null }>(
      `SELECT a.status, d.user_id AS doctor_user_id ${from} WHERE a.id = $1`,
      [id],
    );
    const current = rows[0];
    if (!current) throw notFound('Cita');
    if (req.user!.role === 'doctor' && current.doctor_user_id !== req.user!.id) {
      throw new HttpError(403, 'Solo puedes modificar tus propias citas');
    }
    if (current.status !== 'scheduled') throw new HttpError(422, `La cita ya está ${current.status}`);

    await db.query('UPDATE appointments SET status = $1 WHERE id = $2', [status, id]);
    const updated = await db.query(`SELECT ${columns} ${from} WHERE a.id = $1`, [id]);
    res.json(updated.rows[0]);
  });

  return router;
}
