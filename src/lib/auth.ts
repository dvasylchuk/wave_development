import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { config, isProd } from '../config';
import { pool } from '../db';

export type Role = 'owner' | 'admin' | 'scanner';
export interface Staff { id: number; email: string; role: Role }
export type StaffRequest = Request & { staff?: Staff };

const COOKIE = 'wave_staff';
const RANK: Record<Role, number> = { scanner: 1, admin: 2, owner: 3 };

export const hash = (pw: string) => bcrypt.hash(pw, 10);

export const login = async (email: string, password: string): Promise<Staff | null> => {
  const r = await pool.query<Staff & { password_hash: string }>('SELECT id, email, role, password_hash FROM users WHERE email = lower($1)', [email]);
  const u = r.rows[0];
  // Compare even when the user is missing, so timing does not reveal which emails exist.
  const ok = await bcrypt.compare(password, u?.password_hash ?? '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva');
  return u && ok ? { id: u.id, email: u.email, role: u.role } : null;
};

export const setSession = (res: Response, s: Staff) => {
  const t = jwt.sign({ sub: String(s.id), role: s.role, email: s.email }, config.JWT_SECRET, { expiresIn: '14d' });
  res.cookie(COOKIE, t, { httpOnly: true, sameSite: 'lax', secure: isProd, maxAge: 14 * 24 * 3600_000, path: '/' });
};
export const clearSession = (res: Response) => res.clearCookie(COOKIE, { path: '/' });

/** Require a staff session with at least this role. The role is re-read from the database on each request. */
export const requireRole = (min: Role) => async (req: StaffRequest, res: Response, next: NextFunction) => {
  try {
    const raw = req.cookies?.[COOKIE];
    if (!raw) { res.status(401).json({ error: 'Потрібно увійти' }); return; }
    const d = jwt.verify(raw, config.JWT_SECRET, { algorithms: ['HS256'] }) as jwt.JwtPayload;
    const r = await pool.query<Staff>('SELECT id, email, role FROM users WHERE id = $1', [Number(d.sub)]);
    const u = r.rows[0];
    if (!u) { res.status(401).json({ error: 'Потрібно увійти' }); return; }
    if (RANK[u.role] < RANK[min]) { res.status(403).json({ error: 'Недостатньо прав' }); return; }
    req.staff = u;
    next();
  } catch { res.status(401).json({ error: 'Потрібно увійти' }); }
};

/** First start: create the owner from OWNER_EMAIL / OWNER_PASSWORD if there are no users yet. */
export const ensureOwner = async () => {
  if (!config.OWNER_EMAIL || !config.OWNER_PASSWORD) return;
  const n = await pool.query('SELECT 1 FROM users LIMIT 1');
  if (n.rowCount) return;
  await pool.query("INSERT INTO users (email, password_hash, role) VALUES (lower($1), $2, 'owner')", [config.OWNER_EMAIL, await hash(config.OWNER_PASSWORD)]);
  console.log('owner account created');
};
