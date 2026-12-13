import { describe, expect, it } from 'vitest';
import { cardDetails, safeMask } from './payment';

describe('дані оплати', () => {
  it('зберігає маску банку й усе, що банк сказав про оплату', () => {
    const d = cardDetails({
      status: 'success', amount: 30000, finalAmount: 30000, ccy: 980, createdDate: '2026-12-12T18:00:00Z',
      paymentInfo: { maskedPan: '444403******1902', approvalCode: '662476', rrn: '060189181768', tranId: '13194036', terminal: 'MI001088',
        bank: 'Універсал Банк', paymentSystem: 'Visa', paymentMethod: 'apple', fee: 390, country: '804' },
    });
    expect(d.mask).toBe('444403******1902');
    expect(d.last4).toBe('1902');
    expect(d).toMatchObject({ system: 'visa', method: 'apple', bank: 'Універсал Банк', country: '804' });
    expect(d.info).toMatchObject({ approvalCode: '662476', rrn: '060189181768', tranId: '13194036', fee: 390, status: 'success', finalAmount: 30000 });
  });

  it('повний номер ніколи не зберігається', () => {
    expect(safeMask('4444031234561902')).toBe('444403******1902');
    const d = cardDetails({ paymentInfo: { maskedPan: '4444031234561902' } });
    expect(JSON.stringify(d)).not.toContain('4444031234561902');
  });

  it('без даних — порожньо, без помилок', () => {
    expect(cardDetails(undefined)).toEqual({ mask: null, last4: null, system: null, method: null, bank: null, country: null, info: null });
    expect(cardDetails({ failureReason: 'Недостатньо коштів' }).info).toEqual({ failureReason: 'Недостатньо коштів' });
  });
});
