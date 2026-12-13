import express, { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { pool } from '../db';
import { alert } from '../lib/alert';
import { logEvent } from '../lib/log';
import { verifyWebhook } from '../lib/monobank';
import { syncInvoice } from '../services/orders';

/**
 * monobank webhook. Body must stay raw for the signature check. A valid signature only tells us "something
 * changed for this invoice": the status itself is always re-read from the monobank API (syncInvoice).
 * Answers 200 quickly so monobank does not retry forever; failures are alerted and the sweep catches up.
 */
const router = Router();
router.post('/api/mono/webhook', rateLimit({ windowMs: 60_000, max: 300, standardHeaders: true, legacyHeaders: false }), express.raw({ type: '*/*', limit: '64kb' }), async (req, res) => {
  const raw = req.body as Buffer;
  let invoiceId: string | undefined;
  try { invoiceId = JSON.parse(raw.toString('utf8')).invoiceId; } catch { /* bad body */ }
  let ok = false;
  try { ok = await verifyWebhook(raw, req.get('x-sign')); } catch (e) { void alert(`Не вдалося перевірити підпис вебхука: ${(e as Error).message}`, 'mono-sign'); }
  if (!ok || typeof invoiceId !== 'string') {
    await pool.query('INSERT INTO payment_events (invoice_id, status, verified) VALUES ($1, $2, false)', [typeof invoiceId === 'string' ? invoiceId.slice(0, 64) : null, 'bad_signature']).catch(() => undefined);
    logEvent('webhook_rejected', { reason: ok ? 'no_invoice_id' : 'bad_signature' });
    res.status(400).json({ error: 'bad signature' });
    return;
  }
  try { await syncInvoice(invoiceId); res.json({ ok: true }); } catch (e) {
    void alert(`Вебхук monobank не оброблено (${invoiceId}): ${(e as Error).message}`, 'mono-hook');
    res.status(500).json({ error: 'retry' });
  }
});
export default router;
