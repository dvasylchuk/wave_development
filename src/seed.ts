import { pool } from './db';
import { migrate } from './migrate';

/**
 * First event: Next Wave Party 18.12.2026, Мала опера. Created as a draft; publish it from the admin.
 * Totals are what is LEFT after the WayForPay sales on 12.12 (Early Birds 30 − 22 sold, trio 20 − 1), so the two
 * systems together can't sell more than planned while both are open. Adjust in the admin if WFP sells more.
 * Idempotent: does nothing if the event already exists.
 */
const main = async () => {
  await migrate();
  const exists = await pool.query("SELECT 1 FROM events WHERE slug = 'wave-1812'");
  if (exists.rowCount) { console.log('seed: event exists, nothing to do'); return; }
  const brand = await pool.query<{ id: number }>("INSERT INTO brands (slug, name) VALUES ('next-wave-party', 'Next Wave Party') ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id");
  const ev = await pool.query<{ id: number }>(
    `INSERT INTO events (slug, brand_id, title, starts_at, venue, address, map_url, description, notes, poster_url, status, provider)
     VALUES ('wave-1812', $1, 'Wave 18.12', '2026-12-18T18:00:00+02:00', 'Мала опера', 'вул. Дегтярівська, 5, Київ',
       'https://www.google.com/maps/search/?api=1&query=' || 'Київська+мала+опера+Дегтярівська+5',
       'Закриваємо семестр разом в історичній залі Малої опери: діджей-сет, коктейлі на барі й нагода побачитися з усіма не тільки в аудиторії та познайомитися з новими людьми.',
       'Можна з друзями не з KSE. Алкоголь на барі тільки 18+, бар від локації.', '/img/poster.webp', 'draft', $2) RETURNING id`,
    [brand.rows[0].id, process.env.FAKE_PAYMENTS === 'true' ? 'fake' : 'monobank']);
  const id = ev.rows[0].id;
  const t = (kind: string, name: string, sort: number, total: number, price: number, extra: Record<string, unknown> = {}) =>
    pool.query(`INSERT INTO ticket_types (event_id, kind, name, sort, total, price_uah, people, price_mode, price_plan, info)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [id, kind, name, sort, total, price, extra.people ?? 1, extra.mode ?? 'fixed', JSON.stringify(extra.plan ?? []), extra.info ?? '']);
  await t('wave', 'Early Birds', 1, 8, 300);
  await t('wave', 'Хвиля 1', 2, 40, 350);
  await t('wave', 'Хвиля 2', 3, 40, 400);
  await t('wave', 'Last Call', 4, 30, 450);
  await t('extra', 'Квиток на трьох', 9, 19, 601, { people: 3, mode: 'plan', info: 'Вхід для 3 людей: третій безкоштовно',
    plan: [{ from: '2026-12-14', price: 701 }, { from: '2026-12-16', price: 801 }, { from: '2026-12-18', price: 901 }] });
  const links: [string, string][] = [['ig-bio', 'Instagram, посилання в профілі'], ['ig-reel-1', 'Instagram, рілс із залом'], ['ig-story-1212', 'Instagram, сторіз 12.12'],
    ['tg-pin', 'Telegram, закріплений пост'], ['studrada-email', 'Лист студради'], ['slack', 'Slack KSE'], ['qr-poster', 'QR на постерах']];
  for (const [slug, name] of links) await pool.query('INSERT INTO links (slug, name, event_id) VALUES ($1, $2, $3) ON CONFLICT (slug) DO NOTHING', [slug, name, id]);
  console.log('seed: event wave-1812 created (draft), links:', links.map((l) => l[0]).join(', '));
};
main().then(() => pool.end()).catch((e) => { console.error(e); process.exit(1); });
