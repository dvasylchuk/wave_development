import fs from 'fs';
import path from 'path';
import { ensureDatabase, pool } from './db';

/** Plain SQL migrations from /migrations, applied in name order, each once, each in its own transaction. */
export const migrate = async (): Promise<string[]> => {
  await ensureDatabase();
  await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const dir = path.join(__dirname, '..', 'migrations');
  const done = new Set((await pool.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
  const applied: string[] = [];
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) {
    if (done.has(f)) continue;
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query(fs.readFileSync(path.join(dir, f), 'utf8'));
      await c.query('INSERT INTO schema_migrations (name) VALUES ($1)', [f]);
      await c.query('COMMIT');
      applied.push(f);
    } catch (e) {
      await c.query('ROLLBACK');
      throw new Error(`migration ${f} failed: ${(e as Error).message}`);
    } finally { c.release(); }
  }
  return applied;
};

if (require.main === module) {
  migrate().then((a) => { console.log(a.length ? `applied: ${a.join(', ')}` : 'up to date'); return pool.end(); })
    .catch((e) => { console.error(e); process.exit(1); });
}
