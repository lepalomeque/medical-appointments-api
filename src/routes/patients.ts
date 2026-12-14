import { Router } from 'express';
import { z } from 'zod';
import { Db } from '../db';
import { notFound } from '../errors';
import { requireRole } from '../middleware/auth';

const patientSchema = z.object({
  documentId: z.string().regex(/^\d{10}$/, 'La cédula debe tener 10 dígitos'),
  firstName: z.string().min(2),
  lastName: z.string().min(2),
  birthDate: z.string().date(),
  phone: z.string().max(20).optional(),
  email: z.string().email().optional(),
});

const columns = `id, document_id AS "documentId", first_name AS "firstName", last_name AS "lastName",
  birth_date::text AS "birthDate", phone, email`;

export function patientsRouter(db: Db): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const search = typeof req.query.search === 'string' ? `%${req.query.search.toLowerCase()}%` : null;
    const { rows } = search
      ? await db.query(
          `SELECT ${columns} FROM patients
           WHERE lower(first_name) LIKE $1 OR lower(last_name) LIKE $1 OR document_id LIKE $1
           ORDER BY last_name, first_name`,
          [search],
        )
      : await db.query(`SELECT ${columns} FROM patients ORDER BY last_name, first_name`);
    res.json(rows);
  });

  router.get('/:id', async (req, res) => {
    const { rows } = await db.query(`SELECT ${columns} FROM patients WHERE id = $1`, [Number(req.params.id)]);
    if (!rows[0]) throw notFound('Paciente');
    res.json(rows[0]);
  });

  router.post('/', requireRole('admin', 'receptionist'), async (req, res) => {
    const p = patientSchema.parse(req.body);
    const { rows } = await db.query(
      `INSERT INTO patients (document_id, first_name, last_name, birth_date, phone, email)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${columns}`,
      [p.documentId, p.firstName, p.lastName, p.birthDate, p.phone ?? null, p.email ?? null],
    );
    res.status(201).json(rows[0]);
  });

  router.put('/:id', requireRole('admin', 'receptionist'), async (req, res) => {
    const p = patientSchema.parse(req.body);
    const { rows } = await db.query(
      `UPDATE patients SET document_id = $1, first_name = $2, last_name = $3, birth_date = $4, phone = $5, email = $6
       WHERE id = $7 RETURNING ${columns}`,
      [p.documentId, p.firstName, p.lastName, p.birthDate, p.phone ?? null, p.email ?? null, Number(req.params.id)],
    );
    if (!rows[0]) throw notFound('Paciente');
    res.json(rows[0]);
  });

  return router;
}
