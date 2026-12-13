import { config } from '../config';
import { pool } from '../db';
import { sendMail } from '../lib/mail';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export const fmtDate = (d: Date) => new Intl.DateTimeFormat('uk-UA', { timeZone: 'Europe/Kyiv', weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(d);

export interface OrderView {
  id: string; code: string; token: string; status: string; name: string; email: string; total_uah: number;
  event: { slug: string; title: string; starts_at: Date; venue: string; address: string; map_url: string | null; map_image: string | null; poster_url: string | null; notes: string };
  tickets: { code: string; seq: number; of_group: number; type: string; void: boolean; checked_in: boolean }[];
}

export const loadOrderView = async (where: 'id' | 'token', value: string): Promise<OrderView | null> => {
  const r = await pool.query(
    `SELECT o.id, o.code, o.token, o.status, o.name, o.email, o.total_uah,
            e.slug, e.title, e.starts_at, e.venue, e.address, e.map_url, e.map_image, e.poster_url, e.notes
       FROM orders o JOIN events e ON e.id = o.event_id WHERE o.${where === 'id' ? 'id' : 'token'} = $1`, [value]);
  const o = r.rows[0];
  if (!o) return null;
  const t = await pool.query(
    `SELECT k.code, k.seq, k.of_group, tt.name AS type, k.void, (k.checked_in_at IS NOT NULL) AS checked_in
       FROM tickets k JOIN ticket_types tt ON tt.id = k.ticket_type_id WHERE k.order_id = $1 ORDER BY k.seq`, [o.id]);
  return {
    id: o.id, code: o.code, token: o.token, status: o.status, name: o.name, email: o.email, total_uah: o.total_uah,
    event: { slug: o.slug, title: o.title, starts_at: o.starts_at, venue: o.venue, address: o.address, map_url: o.map_url, map_image: o.map_image ?? null, poster_url: o.poster_url, notes: o.notes ?? '' },
    tickets: t.rows,
  };
};

const kyiv = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('uk-UA', { timeZone: 'Europe/Kyiv', ...o }).format(d);
const abs = (u: string) => (/^https?:\/\//.test(u) ? u : `${config.PUBLIC_URL}${u.startsWith('/') ? '' : '/'}${u}`);
/** Email clients don't all show WebP: use the JPEG next to the poster when there is one (public/img/poster.jpg). */
const emailPoster = (url: string | null) => abs((url || '/img/poster.webp').replace(/\.webp$/i, '.jpg'));
const ymdhms = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
/** "Add to Google Calendar" link: 5 hours from the start. */
export const calendarUrl = (e: OrderView['event'], ticketUrl: string) => {
  const q = new URLSearchParams({
    action: 'TEMPLATE', text: e.title,
    dates: `${ymdhms(e.starts_at)}/${ymdhms(new Date(e.starts_at.getTime() + 5 * 3600_000))}`,
    location: `${e.venue}, ${e.address}`, details: `Квиток: ${ticketUrl}`,
  });
  return `https://calendar.google.com/calendar/render?${q}`;
};
export const mapUrl = (e: OrderView['event']) => e.map_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${e.venue}, ${e.address}`)}`;

/**
 * The tickets email, dark like the poster: poster, big date and time, place with a map button, one QR card per
 * entry (a trio is three cards), add-to-calendar, how to get in. The event note (bar, age) stays on the page only. Table layout and inline styles for email clients;
 * QR images are served by us (/qr/<code>.png) so the email stays small.
 */
export const ticketsMail = (o: OrderView) => {
  const url = `${config.PUBLIC_URL}/t/${o.token}`;
  const e = o.event;
  const valid = o.tickets.filter((t) => !t.void);
  const day = kyiv(e.starts_at, { weekday: 'long' });
  const date = kyiv(e.starts_at, { day: 'numeric', month: 'long' });
  const dateShort = kyiv(e.starts_at, { day: '2-digit', month: '2-digit' });
  const time = kyiv(e.starts_at, { hour: '2-digit', minute: '2-digit' });
  const btn = (href: string, label: string, primary = false) =>
    `<a href="${href}" style="display:inline-block;margin:0 8px 8px 0;padding:13px 18px;border-radius:12px;font:600 15px Arial,sans-serif;text-decoration:none;${primary ? 'background:#9CF2FF;color:#03181c' : 'background:#10303a;color:#F1FFFF;border:1px solid #1d4048'}">${label}</a>`;
  const cards = valid.map((t, i) => `
    <tr><td style="padding:0 0 16px">
      <table width="100%" cellpadding="0" cellspacing="0" style="background:#F1FFFF;border-radius:18px">
        <tr><td style="background:#0B2327;border-radius:18px 18px 0 0;padding:14px 18px">
          <table width="100%" cellpadding="0" cellspacing="0"><tr>
            <td style="font:800 20px Arial,sans-serif;color:#9CF2FF">${esc(e.title)}</td>
            <td align="right" style="font:13px monospace;color:#9DBFC4">${valid.length > 1 ? `${i + 1} з ${valid.length}` : '1 вхід'}</td>
          </tr></table>
        </td></tr>
        <tr><td align="center" style="padding:20px 18px 6px">
          <img src="${config.PUBLIC_URL}/qr/${t.code}.png" width="240" height="240" alt="QR-код квитка ${t.code}" style="display:block;width:240px;height:240px">
        </td></tr>
        <tr><td align="center" style="padding:0 18px 18px;font-family:Arial,sans-serif;color:#03181c">
          <div style="font:14px monospace;letter-spacing:1px;color:#41656a">${t.code}</div>
          <div style="font-weight:700;font-size:16px;margin-top:6px">${esc(i === 0 ? o.name : `Гість ${i + 1}`)}</div>
          <div style="font-size:14px;color:#41656a;margin-top:2px">${esc(t.type)} · ${esc(dateShort)} · ${esc(time)}</div>
        </td></tr>
      </table>
    </td></tr>`).join('');
  const html = `<!doctype html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="dark light"><title>${esc(e.title)}</title></head>
<body style="margin:0;padding:0;background:#061316">
<div style="display:none;max-height:0;overflow:hidden">Твій квиток на ${esc(e.title)}: ${esc(day)}, ${esc(date)}, ${esc(time)}, ${esc(e.venue)}.</div>
<table width="100%" cellpadding="0" cellspacing="0" style="background:#061316"><tr><td align="center" style="padding:20px 12px 32px">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font-family:Arial,sans-serif;color:#F1FFFF">
  <tr><td style="padding-bottom:18px"><img src="${emailPoster(e.poster_url)}" width="520" alt="${esc(e.title)}" style="display:block;width:100%;max-width:520px;height:auto;border-radius:18px"></td></tr>
  <tr><td style="font-size:15px;color:#9DBFC4;padding-bottom:4px">${esc(o.name)}, оплату отримали. Ось твій квиток.</td></tr>
  <tr><td style="font:800 30px Arial,sans-serif;color:#F1FFFF;padding-bottom:16px">${esc(e.title)}</td></tr>
  <tr><td style="padding-bottom:18px">
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#0B2327;border:1px solid #1d4048;border-radius:16px">
      <tr><td style="padding:16px 18px;border-bottom:1px solid #1d4048">
        <div style="font-size:13px;color:#9DBFC4">Коли</div>
        <div style="font:800 24px Arial,sans-serif;color:#9CF2FF;margin-top:2px">${esc(date)}, ${esc(time)}</div>
        <div style="font-size:14px;color:#F1FFFF;margin-top:2px">${esc(day)}</div>
      </td></tr>
      <tr><td style="padding:16px 18px">
        <div style="font-size:13px;color:#9DBFC4">Де</div>
        <div style="font-weight:700;font-size:17px;margin-top:2px">${esc(e.venue)}</div>
        <div style="font-size:14px;color:#F1FFFF;margin-top:2px">${esc(e.address)}</div>
      </td></tr>${e.map_image ? `
      <tr><td style="padding:0 18px 16px"><a href="${esc(mapUrl(e))}"><img src="${esc(abs(e.map_image))}" width="100%" alt="Мапа: ${esc(e.venue)}" style="display:block;width:100%;max-width:524px;height:auto;border-radius:12px;border:1px solid #1d4048"></a></td></tr>` : ''}
    </table>
  </td></tr>
  <tr><td style="padding-bottom:16px">${btn(url, 'Відкрити квиток', true)}${btn(mapUrl(e), 'Відкрити на мапі')}${btn(calendarUrl(e, url), 'Додати в календар')}</td></tr>
  <tr><td style="font:700 18px Arial,sans-serif;padding:8px 0 12px">${valid.length > 1 ? `Квитки: ${valid.length} входи` : 'Квиток'}</td></tr>
  ${cards}
  <tr><td style="background:#0B2327;border:1px solid #1d4048;border-radius:16px;padding:16px 18px;font-size:14px;line-height:1.55;color:#F1FFFF">
    <b>Як пройти</b><br>
    Покажи QR на вході з екрана телефона, можна й роздрукований. Кожен QR пропускає одну людину і лише один раз.${valid.length > 1 ? ' Друзям перешли їхні QR або посилання на квиток: кожен може пройти сам.' : ''}<br>
    Не публікуй QR у соцмережах.
  </td></tr>
  <tr><td style="font-size:12px;line-height:1.5;color:#9DBFC4;padding-top:18px">
    Замовлення ${o.code} · ${o.total_uah} грн. Квиток завжди відкривається за посиланням: <a href="${url}" style="color:#9CF2FF">${url.replace(/^https?:\/\//, '')}</a><br>
    Питання: ${esc(config.CONTACT_TELEGRAM)} у Telegram або ${esc(config.CONTACT_EMAIL)}.
  </td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    `${o.name}, оплату отримали. Твій квиток на ${e.title}.`, '',
    `Коли: ${day}, ${date}, ${time}`, `Де: ${e.venue}, ${e.address}`, `Мапа: ${mapUrl(e)}`, '',
    `Квиток (QR): ${url}`,
    ...valid.map((t, i) => `${valid.length > 1 ? `${i + 1} з ${valid.length}` : 'Вхід'}: ${t.code} (${t.type})`), '',
    'Покажи QR на вході. Кожен QR пропускає одну людину і лише один раз.',
    '', `Замовлення ${o.code}, ${o.total_uah} грн. Питання: ${config.CONTACT_TELEGRAM} або ${config.CONTACT_EMAIL}.`,
  ].filter((l) => l !== undefined).join('\n');
  return { subject: `Квиток: ${e.title}, ${date} о ${time}`, html, text };
};

export const sendTicketsMail = async (orderId: string) => {
  const o = await loadOrderView('id', orderId);
  if (!o) throw new Error('order not found');
  if (o.status !== 'paid') throw new Error(`order ${o.code} is ${o.status}`);
  const m = ticketsMail(o);
  await sendMail({ to: o.email, ...m });
};
