/**
 * Pure pricing rules (no database): which wave is on sale, what each type costs right now, whether to show
 * "залишилось мало". The server computes the offer from these rules at the moment of the order, so the page
 * can never sell a closed wave or an old price.
 */

export interface TypeRow {
  id: number;
  kind: 'wave' | 'extra';
  name: string;
  info: string;
  sort: number;
  total: number;
  people: number;
  price_mode: 'fixed' | 'plan' | 'wave_multiple';
  price_uah: number;
  price_plan: { from: string; price: number }[];
  multiplier: number;
  plus_uah: number;
  sales_from: Date | null;
  sales_until: Date | null;
  hidden: boolean;
  /** Paid tickets plus seats held by unpaid orders that have not expired yet. */
  used: number;
}

export interface OfferItem {
  id: number;
  kind: 'wave' | 'extra';
  name: string;
  info: string;
  people: number;
  price: number;
  left: number;
  low: boolean;
}
export interface Offer {
  /** The wave on sale now, or null when all waves are sold out or closed. */
  wave: OfferItem | null;
  extras: OfferItem[];
  /** The whole ladder for the page: names and prices, with state. */
  ladder: { id: number; name: string; price: number; state: 'gone' | 'now' | 'next' }[];
}

/** Calendar date in Kyiv, YYYY-MM-DD. */
export const kyivDate = (d: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

/** Few seats left: under about 30% of the type (5..15 seats). We never show exact numbers. */
export const isLow = (left: number, total: number) => left > 0 && left <= Math.max(5, Math.min(15, Math.ceil(total * 0.3)));

const open = (t: TypeRow, now: Date) =>
  !t.hidden && (!t.sales_from || t.sales_from <= now) && (!t.sales_until || t.sales_until > now);

export const planPrice = (t: Pick<TypeRow, 'price_uah' | 'price_plan'>, now: Date): number => {
  const today = kyivDate(now);
  let price = t.price_uah;
  for (const step of [...t.price_plan].sort((a, b) => a.from.localeCompare(b.from))) if (step.from <= today) price = step.price;
  return price;
};

export const priceOf = (t: TypeRow, wavePrice: number | null, now: Date): number | null => {
  if (t.price_mode === 'fixed') return t.price_uah;
  if (t.price_mode === 'plan') return planPrice(t, now);
  return wavePrice === null ? null : wavePrice * t.multiplier + t.plus_uah;
};

export const buildOffer = (types: TypeRow[], now: Date): Offer => {
  const waves = types.filter((t) => t.kind === 'wave').sort((a, b) => a.sort - b.sort || a.id - b.id);
  const current = waves.find((w) => open(w, now) && w.used < w.total) ?? null;
  const item = (t: TypeRow, price: number): OfferItem => {
    const left = Math.max(0, t.total - t.used);
    return { id: t.id, kind: t.kind, name: t.name, info: t.info, people: t.people, price, left, low: isLow(left, t.total) };
  };
  const wave = current ? item(current, priceOf(current, null, now)!) : null;
  const extras: OfferItem[] = [];
  for (const t of types.filter((x) => x.kind === 'extra').sort((a, b) => a.sort - b.sort || a.id - b.id)) {
    if (!open(t, now) || t.used >= t.total) continue;
    const p = priceOf(t, wave?.price ?? null, now);
    if (p !== null) extras.push(item(t, p));
  }
  const ladder = waves.filter((w) => !w.hidden).map((w) => ({
    id: w.id, name: w.name, price: priceOf(w, null, now)!,
    state: (current && w.id === current.id ? 'now' : current && w.sort > current.sort ? 'next' : 'gone') as 'gone' | 'now' | 'next',
  }));
  return { wave, extras, ladder };
};

/** What the buyer may order right now; null with a reason when not allowed. */
export const checkOrder = (offer: Offer, typeId: number, qty: number, orderLimit: number | null):
  { ok: true; item: OfferItem } | { ok: false; reason: 'not_on_sale' | 'sold_out' | 'too_many' | 'bad_qty' } => {
  if (!Number.isInteger(qty) || qty < 1) return { ok: false, reason: 'bad_qty' };
  const item = offer.wave?.id === typeId ? offer.wave : offer.extras.find((e) => e.id === typeId);
  if (!item) return { ok: false, reason: 'not_on_sale' };
  if (orderLimit !== null && qty > orderLimit) return { ok: false, reason: 'too_many' };
  if (qty > item.left) return { ok: false, reason: 'sold_out' };
  return { ok: true, item };
};
