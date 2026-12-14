import { readFileSync } from 'fs';
import { join } from 'path';
import bcrypt from 'bcryptjs';
import { config } from '../config';
import { createPool, Db } from './index';

export async function migrate(db: Db): Promise<void> {
  const sql = readFileSync(join(__dirname, 'schema.sql'), 'utf8');
  await db.query(sql);
}

export async function seedAdmin(db: Db, email: string, password: string): Promise<void> {
  const hash = await bcrypt.hash(password, 10);
  await db.query(
    `INSERT INTO users (email, password_hash, full_name, role)
     VALUES ($1, $2, 'Administrador', 'admin') ON CONFLICT (email) DO NOTHING`,
    [email, hash],
  );
}

if (require.main === module) {
  const pool = createPool(config.databaseUrl);
  migrate(pool)
    .then(() => seedAdmin(pool, process.env.ADMIN_EMAIL ?? 'admin@clinica.test', process.env.ADMIN_PASSWORD ?? 'Admin1234'))
    .then(() => console.log('Migración completada'))
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
