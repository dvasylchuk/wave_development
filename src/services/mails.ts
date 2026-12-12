import { config } from '../config';
import { pool } from '../db';
import { sendMail } from '../lib/mail';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export const fmtDate = (d: Date) => new Intl.DateTimeFormat('uk-UA', { timeZone: 'Europe/Kyiv', weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(d);

export interface OrderView {
  id: string; code: string; token: string; status: string; name: string; email: string; total_uah: number;
  event: { slug: string; title: string; starts_at: Date; venue: string; address: string; map_url: string | null; poster_url: string | null };
  tickets: { code: string; seq: number; of_group: number; type: string; void: boolean; checked_in: boolean }[];
}

export const loadOrderView = async (where: 'id' | 'token', value: string): Promise<OrderView | null> => {
  const r = await pool.query(
    `SELECT o.id, o.code, o.token, o.status, o.name, o.email, o.total_uah,
            e.slug, e.title, e.starts_at, e.venue, e.address, e.map_url, e.poster_url
       FROM orders o JOIN events e ON e.id = o.event_id WHERE o.${where === 'id' ? 'id' : 'token'} = $1`, [value]);
  const o = r.rows[0];
  if (!o) return null;
  const t = await pool.query(
    `SELECT k.code, k.seq, k.of_group, tt.name AS type, k.void, (k.checked_in_at IS NOT NULL) AS checked_in
       FROM tickets k JOIN ticket_types tt ON tt.id = k.ticket_type_id WHERE k.order_id = $1 ORDER BY k.seq`, [o.id]);
  return {
    id: o.id, code: o.code, token: o.token, status: o.status, name: o.name, email: o.email, total_uah: o.total_uah,
    event: { slug: o.slug, title: o.title, starts_at: o.starts_at, venue: o.venue, address: o.address, map_url: o.map_url, poster_url: o.poster_url },
    tickets: t.rows,
  };
};

/** The tickets email: one QR per entry, a link to the ticket page, the event facts. Dark like the poster. */
export const ticketsMail = (o: OrderView) => {
  const url = `${config.PUBLIC_URL}/t/${o.token}`;
  const when = fmtDate(o.event.starts_at);
  const qrs = o.tickets.filter((t) => !t.void).map((t, i, all) => `
    <tr><td style="padding:18px 0;border-top:1px solid #1d4048" align="center">
      <img src="${config.PUBLIC_URL}/qr/${t.code}.png" width="220" height="220" alt="QR ${t.code}" style="display:block;background:#fff;border-radius:12px;padding:8px">
      <div style="font:14px monospace;color:#9DBFC4;margin-top:8px">${t.code}</div>
      <div style="font:600 15px Arial,sans-serif;color:#F1FFFF;margin-top:4px">${esc(t.type)}${all.length > 1 ? ` · ${i + 1} з ${all.length}` : ''}</div>
    </td></tr>`).join('');
  const html = `<!doctype html><html><body style="margin:0;background:#061316">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#061316"><tr><td align="center" style="padding:24px 12px">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font-family:Arial,sans-serif;color:#F1FFFF">
    <tr><td style="font:800 34px Arial,sans-serif;color:#9CF2FF;padding-bottom:6px">wave</td></tr>
    <tr><td style="font:600 20px Arial,sans-serif;padding-bottom:4px">${esc(o.event.title)}</td></tr>
    <tr><td style="color:#9DBFC4;font-size:15px;padding-bottom:16px">${esc(when)} · ${esc(o.event.venue)}, ${esc(o.event.address)}</td></tr>
    <tr><td style="font-size:15px;padding-bottom:16px">${esc(o.name)}, твій квиток нижче. Покажи QR на вході: з екрана телефона або роздрукований.${o.tickets.length > 1 ? ' Кожен QR це окремий вхід, можна переслати друзям.' : ''}</td></tr>
    <tr><td style="padding-bottom:18px"><a href="${url}" style="display:inline-block;background:#9CF2FF;color:#03181c;font:600 16px Arial,sans-serif;padding:14px 22px;border-radius:12px;text-decoration:none">Відкрити квиток</a></td></tr>
    ${qrs}
    <tr><td style="color:#9DBFC4;font-size:13px;padding-top:18px;border-top:1px solid #1d4048">Замовлення ${o.code} · ${o.total_uah} грн. Питання: ${esc(config.CONTACT_TELEGRAM)} у Telegram або ${esc(config.CONTACT_EMAIL)}.<br>${esc(config.SELLER_NAME)}</td></tr>
  </table></td></tr></table></body></html>`;
  const text = `${o.event.title}\n${when}, ${o.event.venue}, ${o.event.address}\n\nТвій квиток: ${url}\nЗамовлення ${o.code}, ${o.total_uah} грн.\nКоди: ${o.tickets.filter((t) => !t.void).map((t) => t.code).join(', ')}`;
  return { subject: `Квиток на ${o.event.title}`, html, text };
};

export const sendTicketsMail = async (orderId: string) => {
  const o = await loadOrderView('id', orderId);
  if (!o) throw new Error('order not found');
  if (o.status !== 'paid') throw new Error(`order ${o.code} is ${o.status}`);
  const m = ticketsMail(o);
  await sendMail({ to: o.email, ...m });
};
