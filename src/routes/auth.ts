import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Db } from '../db';
import { HttpError } from '../errors';
import { authenticate, requireRole, signToken } from '../middleware/auth';

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });
const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  fullName: z.string().min(3),
  role: z.enum(['admin', 'receptionist', 'doctor']),
});

export function authRouter(db: Db): Router {
  const router = Router();

  router.post('/login', async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const { rows } = await db.query('SELECT id, email, role, password_hash FROM users WHERE email = $1', [email]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      throw new HttpError(401, 'Credenciales incorrectas');
    }
    res.json({ token: signToken({ id: user.id, email: user.email, role: user.role }), role: user.role });
  });

  // Solo un administrador puede crear usuarios del sistema
  router.post('/users', authenticate, requireRole('admin'), async (req, res) => {
    const data = registerSchema.parse(req.body);
    const hash = await bcrypt.hash(data.password, 10);
    const { rows } = await db.query(
      `INSERT INTO users (email, password_hash, full_name, role) VALUES ($1, $2, $3, $4)
       RETURNING id, email, full_name AS "fullName", role`,
      [data.email, hash, data.fullName, data.role],
    );
    res.status(201).json(rows[0]);
  });

  return router;
}
