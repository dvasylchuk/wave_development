import { Pool, PoolClient } from 'pg';
import { config } from './config';

/**
 * Wave lives in its own database inside the shared Postgres instance (laso-db), so its data never mixes
 * with mealmi's. DATABASE_URL points at the instance; we connect to WAVE_DB_NAME, creating it on first start.
 */
const withDb = (url: string, db: string) => { const u = new URL(url); u.pathname = '/' + db; return u.toString(); };
const ssl = config.DB_SSL ? { rejectUnauthorized: false } : undefined;

export const ensureDatabase = async (): Promise<void> => {
  const url = new URL(config.DATABASE_URL);
  if (url.pathname.replace('/', '') === config.WAVE_DB_NAME) return;
  const admin = new Pool({ connectionString: config.DATABASE_URL, ssl, max: 1 });
  try {
    const r = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [config.WAVE_DB_NAME]);
    if (!r.rowCount) await admin.query(`CREATE DATABASE ${config.WAVE_DB_NAME}`);
  } finally { await admin.end(); }
};

export const pool = new Pool({ connectionString: withDb(config.DATABASE_URL, config.WAVE_DB_NAME), ssl, max: 10 });

export const tx = async <T>(fn: (c: PoolClient) => Promise<T>): Promise<T> => {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally { c.release(); }
};
