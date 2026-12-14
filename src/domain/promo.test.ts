import { describe, expect, it } from 'vitest';
import { applyPromo, checkPromo, normalizeCode, promoAllowed, randomCode, type PromoRow } from './promo';

const p = (o: Partial<PromoRow> = {}): PromoRow => ({ id: 1, code: 'WAVE10', event_id: 1, kind: 'percent', value: 10, max_uses: null, valid_until: null, active: true, used: 0, ...o });
const now = new Date('2026-12-14T12:00:00Z');

describe('промокоди', () => {
  it('знижка у відсотках і в гривнях, не більша за замовлення', () => {
    expect(applyPromo(350, { kind: 'percent', value: 10 })).toEqual({ discount: 35, total: 315 });
    expect(applyPromo(701, { kind: 'percent', value: 15 })).toEqual({ discount: 105, total: 596 });
    expect(applyPromo(350, { kind: 'amount', value: 50 })).toEqual({ discount: 50, total: 300 });
    expect(applyPromo(300, { kind: 'amount', value: 500 })).toEqual({ discount: 300, total: 0 });
    expect(applyPromo(350, { kind: 'percent', value: 100 })).toEqual({ discount: 350, total: 0 });
  });

  it('одноразовий після використання більше не діє, багаторазовий — до ліміту або без нього', () => {
    expect(checkPromo(p({ max_uses: 1, used: 0 }), 1, now)).toBeNull();
    expect(checkPromo(p({ max_uses: 1, used: 1 }), 1, now)).toBe('used_up');
    expect(checkPromo(p({ max_uses: 20, used: 19 }), 1, now)).toBeNull();
    expect(checkPromo(p({ max_uses: null, used: 500 }), 1, now)).toBeNull();
  });

  it('вимкнений, прострочений, на іншу подію, неіснуючий', () => {
    expect(checkPromo(null, 1, now)).toBe('not_found');
    expect(checkPromo(p({ active: false }), 1, now)).toBe('inactive');
    expect(checkPromo(p({ valid_until: new Date('2026-12-14T11:59:00Z') }), 1, now)).toBe('expired');
    expect(checkPromo(p({ event_id: 2 }), 1, now)).toBe('other_event');
    expect(checkPromo(p({ event_id: null }), 1, now)).toBeNull();
  });

  it('код вводиться як завгодно: малими, з пробілами, кирилицею схожих літер', () => {
    expect(normalizeCode(' wave10 ')).toBe('WAVE10');
    expect(normalizeCode('КSЕ-2026')).toBe('KSE-2026');
    expect(normalizeCode('ab')).toBeNull();
    expect(normalizeCode('знижка')).toBeNull();
  });

  it('промокод діє на квитки хвиль, а не на «Квиток на трьох»', () => {
    expect(promoAllowed('wave')).toBe(true);
    expect(promoAllowed('extra')).toBe(false);
  });

  it('згенерований код без схожих символів', () => {
    const c = randomCode(8);
    expect(c).toMatch(/^[A-Z2-9]{8}$/);
    expect(c).not.toMatch(/[01OIL]/);
  });
});
