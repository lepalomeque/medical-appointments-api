import request from 'supertest';
import { Pool } from 'pg';
import { createApp } from '../src/app';
import { migrate, seedAdmin } from '../src/db/migrate';

export const ADMIN = { email: 'admin@clinica.test', password: 'Admin1234' };

/** Crea un esquema limpio para cada archivo de pruebas, así no dependen unas de otras. */
export async function setupTestApp() {
  const url = process.env.DATABASE_URL_TEST ?? 'postgres://clinic:clinic@localhost:5432/clinic';
  const schema = `test_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
  const admin = new Pool({ connectionString: url });
  await admin.query(`CREATE SCHEMA ${schema}`);
  await admin.end();

  const pool = new Pool({ connectionString: url, options: `-c search_path=${schema}` });
  await migrate(pool);
  await seedAdmin(pool, ADMIN.email, ADMIN.password);
  const app = createApp(pool);

  const login = async (email = ADMIN.email, password = ADMIN.password) => {
    const res = await request(app).post('/api/auth/login').send({ email, password });
    return res.body.token as string;
  };

  const teardown = async () => {
    await pool.query(`DROP SCHEMA ${schema} CASCADE`);
    await pool.end();
  };

  return { app, pool, login, teardown };
}

export function futureDate(daysAhead: number, hour: number, minute = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  d.setUTCHours(hour, minute, 0, 0);
  return d.toISOString();
}
