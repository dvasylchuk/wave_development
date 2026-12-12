import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import { pool } from '../db';
import { requireRole, type StaffRequest } from '../lib/auth';

/**
 * Door scanner API (role scanner and above). The check-in is one atomic UPDATE: two phones scanning the same
 * code at the same moment can't both let it in. The ticket list for offline mode holds codes and types only.
 */
const router = Router();
router.use('/api/scan', requireRole('scanner'));
const wrap = (fn: (req: StaffRequest, res: Response) => Promise<unknown>) => (req: StaffRequest, res: Response, next: NextFunction) => { fn(req, res).catch(next); };

const CODE = /^[A-Z2-9]{14}$/;
/** QR holds https://<site>/c/<CODE>; staff can also type the code. */
export const parseCode = (raw: string): string | null => {
  const m = raw.trim().toUpperCase().match(/([A-Z2-9]{14})\/?$/);
  return m && CODE.test(m[1]) ? m[1] : null;
};

router.get('/api/scan/events', wrap(async (_req, res) => {
  const r = await pool.query(`SELECT id, slug, title, starts_at FROM events WHERE status <> 'draft' AND starts_at > now() - interval '2 days' ORDER BY starts_at`);
  res.json({ events: r.rows });
}));

router.get('/api/scan/events/:id/tickets', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const r = await pool.query(`SELECT k.code, t.name AS type, k.seq, k.of_group, k.void, k.checked_in_at, o.code AS order_code
    FROM tickets k JOIN ticket_types t ON t.id = k.ticket_type_id JOIN orders o ON o.id = k.order_id WHERE k.event_id = $1`, [id]);
  const c = await pool.query(`SELECT COUNT(*) FILTER (WHERE checked_in_at IS NOT NULL)::int AS inside, COUNT(*) FILTER (WHERE NOT void)::int AS total FROM tickets WHERE event_id = $1`, [id]);
  res.set('Cache-Control', 'no-store').json({ tickets: r.rows, ...c.rows[0], at: new Date().toISOString() });
}));

export type ScanResult = { result: 'ok' | 'already' | 'not_found' | 'void' | 'wrong_event'; type?: string; group?: string; at?: string; inside?: number };

export const checkIn = async (eventId: number, raw: string, device: string, userId: number, at?: Date): Promise<ScanResult> => {
  const code = parseCode(raw);
  const log = (result: ScanResult['result']) => pool.query('INSERT INTO scans (event_id, code, result, device, by_user, at) VALUES ($1, $2, $3, $4, $5, $6)',
    [eventId, (code ?? raw).slice(0, 64), result, device.slice(0, 60), userId, at ?? new Date()]);
  if (!code) { await log('not_found'); return { result: 'not_found' }; }
  const upd = await pool.query<{ type: string; seq: number; of_group: number; order_id: string }>(
    `UPDATE tickets k SET checked_in_at = $3, checked_in_by = $4 FROM ticket_types t
      WHERE k.code = $1 AND k.event_id = $2 AND NOT k.void AND k.checked_in_at IS NULL AND t.id = k.ticket_type_id
      RETURNING t.name AS type, k.seq, k.of_group, k.order_id`, [code, eventId, at ?? new Date(), device.slice(0, 60)]);
  const inside = async () => (await pool.query('SELECT COUNT(*)::int AS n FROM tickets WHERE event_id = $1 AND checked_in_at IS NOT NULL', [eventId])).rows[0].n as number;
  if (upd.rows[0]) {
    const u = upd.rows[0];
    let group: string | undefined;
    if (u.of_group > 1) {
      const g = await pool.query(`SELECT COUNT(*) FILTER (WHERE checked_in_at IS NOT NULL)::int AS used, COUNT(*)::int AS total FROM tickets WHERE order_id = $1 AND of_group > 1 AND NOT void`, [u.order_id]);
      group = `${g.rows[0].used} з ${g.rows[0].total}`;
    }
    await log('ok');
    return { result: 'ok', type: u.type, group, inside: await inside() };
  }
  const k = (await pool.query<{ event_id: number; void: boolean; checked_in_at: Date | null; checked_in_by: string | null }>(
    'SELECT event_id, void, checked_in_at, checked_in_by FROM tickets WHERE code = $1', [code])).rows[0];
  const result: ScanResult['result'] = !k ? 'not_found' : k.event_id !== eventId ? 'wrong_event' : k.void ? 'void' : 'already';
  await log(result);
  return { result, at: k?.checked_in_at?.toISOString(), inside: await inside() };
};

router.post('/api/scan/checkin', wrap(async (req, res) => {
  const p = z.object({ eventId: z.number().int(), code: z.string().max(300), device: z.string().max(60).default('') }).safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: 'bad request' }); return; }
  res.json(await checkIn(p.data.eventId, p.data.code, p.data.device, req.staff!.id));
}));

/** Scans made while offline, sent when the phone is back online. */
router.post('/api/scan/sync', wrap(async (req, res) => {
  const p = z.object({ eventId: z.number().int(), device: z.string().max(60).default(''),
    scans: z.array(z.object({ code: z.string().max(300), at: z.string().datetime() })).max(500) }).safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: 'bad request' }); return; }
  const results = [];
  for (const s of p.data.scans) results.push({ code: s.code, ...(await checkIn(p.data.eventId, s.code, p.data.device + ' (offline)', req.staff!.id, new Date(s.at))) });
  res.json({ results });
}));

export default router;
