import { Router } from 'express';
import { z } from 'zod';
import { Db } from '../db';
import { requireRole } from '../middleware/auth';

const doctorSchema = z.object({
  fullName: z.string().min(3),
  specialty: z.string().min(3),
  userId: z.number().int().positive().optional(),
});

export function doctorsRouter(db: Db): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    const { rows } = await db.query(
      `SELECT id, full_name AS "fullName", specialty, active FROM doctors WHERE active = true ORDER BY full_name`,
    );
    res.json(rows);
  });

  router.post('/', requireRole('admin'), async (req, res) => {
    const d = doctorSchema.parse(req.body);
    const { rows } = await db.query(
      `INSERT INTO doctors (full_name, specialty, user_id) VALUES ($1, $2, $3)
       RETURNING id, full_name AS "fullName", specialty, active`,
      [d.fullName, d.specialty, d.userId ?? null],
    );
    res.status(201).json(rows[0]);
  });

  return router;
}
