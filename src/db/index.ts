import { Pool } from 'pg';

/** Lo mínimo que la app necesita de la base de datos. Permite usar pg en producción y pg-mem en las pruebas. */
export interface Db {
  query<T = any>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

export function createPool(connectionString: string): Pool {
  return new Pool({ connectionString });
}
