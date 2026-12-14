/** Promo codes: pure rules, tested in promo.test.ts. The database lock and use count live in services/orders.ts. */
export type PromoRow = {
  id: number; code: string; event_id: number | null; kind: 'percent' | 'amount'; value: number;
  max_uses: number | null; valid_until: Date | null; active: boolean; used: number;
};
export type PromoReason = 'not_found' | 'inactive' | 'expired' | 'used_up' | 'other_event' | 'not_for_type';

export const PROMO_MESSAGES: Record<PromoReason, string> = {
  not_found: 'Такого промокоду немає. Перевір, чи правильно введено.',
  inactive: 'Цей промокод вимкнено.',
  expired: 'Термін дії промокоду минув.',
  used_up: 'Цей промокод уже використано.',
  other_event: 'Цей промокод діє на іншу подію.',
  not_for_type: 'Промокод не діє на цей квиток: у нього вже акційна ціна.',
};

/** What people type: any case, spaces around, Cyrillic look-alikes of Latin letters. */
const LOOKALIKE: Record<string, string> = { А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X', І: 'I', У: 'Y' };
export const normalizeCode = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null;
  const s = [...raw.trim().toUpperCase()].map((ch) => LOOKALIKE[ch] ?? ch).join('').replace(/\s+/g, '');
  return /^[A-Z0-9-]{3,30}$/.test(s) ? s : null;
};

export const checkPromo = (p: PromoRow | null | undefined, eventId: number, now: Date): PromoReason | null => {
  if (!p) return 'not_found';
  if (!p.active) return 'inactive';
  if (p.event_id !== null && p.event_id !== eventId) return 'other_event';
  if (p.valid_until && p.valid_until <= now) return 'expired';
  if (p.max_uses !== null && p.used >= p.max_uses) return 'used_up';
  return null;
};

/** Promo codes are for wave tickets only; extras like the ticket for three already are a deal. */
export const promoAllowed = (kind: 'wave' | 'extra'): boolean => kind === 'wave';

/** Discount on the whole order, whole hryvnias, never more than the order itself. */
export const applyPromo = (subtotal: number, p: Pick<PromoRow, 'kind' | 'value'>): { discount: number; total: number } => {
  const raw = p.kind === 'percent' ? Math.round(subtotal * Math.min(p.value, 100) / 100) : p.value;
  const discount = Math.max(0, Math.min(subtotal, raw));
  return { discount, total: subtotal - discount };
};

export const promoLabel = (p: Pick<PromoRow, 'kind' | 'value'>): string => (p.kind === 'percent' ? `−${p.value}%` : `−${p.value} ₴`);

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
export const randomCode = (len = 8, rnd: () => number = Math.random): string =>
  Array.from({ length: len }, () => ALPHABET[Math.floor(rnd() * ALPHABET.length)]).join('');
