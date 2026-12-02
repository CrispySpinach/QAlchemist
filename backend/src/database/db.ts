import pg from 'pg';
import { loadConfig } from '../config/env.js';

const { Pool } = pg;
export const pool = new Pool({ connectionString: loadConfig().DATABASE_URL });
export type Queryable = { query: <T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, values?: unknown[]) => Promise<pg.QueryResult<T>> };
export const query = <T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, values?: unknown[]) => pool.query<T>(text, values);

/** Run `fn` inside a transaction on a dedicated client; the client satisfies Queryable. */
export async function withTransaction<T>(fn: (client: Queryable) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
