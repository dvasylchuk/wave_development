import { describe, expect, it } from 'vitest';
import { buildOffer, checkOrder, isLow, kyivDate, type TypeRow } from './pricing';

const t = (o: Partial<TypeRow>): TypeRow => ({
  id: 1, kind: 'wave', name: 'W', info: '', sort: 0, total: 30, people: 1, price_mode: 'fixed', price_uah: 300,
  price_plan: [], multiplier: 2, plus_uah: 1, sales_from: null, sales_until: null, hidden: false, used: 0, ...o,
});
const ladder = (usedEB: number) => [
  t({ id: 1, name: 'Early Birds', sort: 1, total: 30, price_uah: 300, used: usedEB }),
  t({ id: 2, name: 'Хвиля 1', sort: 2, total: 40, price_uah: 350 }),
  t({ id: 3, name: 'Хвиля 2', sort: 3, total: 40, price_uah: 400 }),
  t({ id: 4, name: 'Last Call', sort: 4, total: 30, price_uah: 450 }),
  t({ id: 5, kind: 'extra', name: 'Квиток на трьох', sort: 9, total: 20, people: 3, price_mode: 'plan', price_uah: 601,
    price_plan: [{ from: '2026-12-14', price: 701 }, { from: '2026-12-16', price: 801 }, { from: '2026-12-18', price: 901 }], used: 1 }),
];
const at = (s: string) => new Date(s);

describe('хвилі', () => {
  it('у продажу лише перша хвиля з місцями', () => {
    const o = buildOffer(ladder(22), at('2026-12-12T15:00:00Z'));
    expect(o.wave).toMatchObject({ name: 'Early Birds', price: 300, left: 8, low: true });
    expect(o.ladder.map((l) => l.state)).toEqual(['now', 'next', 'next', 'next']);
  });
  it('коли хвиля скінчилась, відкривається наступна', () => {
    const o = buildOffer(ladder(30), at('2026-12-12T15:00:00Z'));
    expect(o.wave).toMatchObject({ name: 'Хвиля 1', price: 350, low: false });
    expect(o.ladder[0].state).toBe('gone');
  });
  it('усе продано — хвилі немає', () => {
    const types = ladder(30).map((x) => (x.kind === 'wave' ? { ...x, used: x.total } : x));
    expect(buildOffer(types, at('2026-12-12T15:00:00Z')).wave).toBeNull();
  });
  it('хвиля з датою закінчення продажу закривається вчасно', () => {
    const types = ladder(0); types[0].sales_until = at('2026-12-13T00:00:00Z');
    expect(buildOffer(types, at('2026-12-13T00:00:01Z')).wave?.name).toBe('Хвиля 1');
  });
});

describe('квиток на трьох', () => {
  it('ціна за датами київського часу', () => {
    expect(buildOffer(ladder(0), at('2026-12-13T21:59:00Z')).extras[0].price).toBe(601); // 23:59 у Києві 13.12
    expect(buildOffer(ladder(0), at('2026-12-13T22:00:00Z')).extras[0].price).toBe(701); // 00:00 у Києві 14.12
    expect(buildOffer(ladder(0), at('2026-12-18T10:00:00Z')).extras[0].price).toBe(901);
  });
  it('або 2 × ціна поточної хвилі + 1', () => {
    const types = ladder(30); types[4] = { ...types[4], price_mode: 'wave_multiple' };
    expect(buildOffer(types, at('2026-12-12T15:00:00Z')).extras[0].price).toBe(701);
  });
});

describe('замовлення', () => {
  const offer = buildOffer(ladder(22), at('2026-12-12T15:00:00Z'));
  it('не можна купити закриту чи наступну хвилю', () => {
    expect(checkOrder(offer, 2, 1, null)).toEqual({ ok: false, reason: 'not_on_sale' });
  });
  it('не більше, ніж лишилось', () => {
    expect(checkOrder(offer, 1, 9, null)).toEqual({ ok: false, reason: 'sold_out' });
    expect(checkOrder(offer, 1, 8, null).ok).toBe(true);
  });
  it('ліміт на замовлення й погана кількість', () => {
    expect(checkOrder(offer, 1, 5, 4)).toEqual({ ok: false, reason: 'too_many' });
    expect(checkOrder(offer, 1, 0, null)).toEqual({ ok: false, reason: 'bad_qty' });
    expect(checkOrder(offer, 1, 1.5, null)).toEqual({ ok: false, reason: 'bad_qty' });
  });
  it('«залишилось мало» без точних цифр', () => {
    expect(isLow(8, 30)).toBe(true);
    expect(isLow(30, 40)).toBe(false);
    expect(isLow(0, 30)).toBe(false);
  });
  it('дата за Києвом', () => { expect(kyivDate(at('2026-12-17T22:30:00Z'))).toBe('2026-12-18'); });
});
