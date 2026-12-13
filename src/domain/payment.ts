/** monobank's invoice status: the part about how it was paid. */
export type PaymentInfo = {
  maskedPan?: string; approvalCode?: string; rrn?: string; tranId?: string; terminal?: string; bank?: string;
  paymentSystem?: string; paymentMethod?: string; fee?: number; country?: string; agentFee?: number; [k: string]: unknown;
};
export type InvoiceAnswer = {
  status?: string; failureReason?: string; errCode?: string; amount?: number; finalAmount?: number; ccy?: number;
  createdDate?: string; modifiedDate?: string; paymentInfo?: PaymentInfo;
};
export type CardDetails = {
  mask: string | null; last4: string | null; system: string | null; method: string | null; bank: string | null; country: string | null;
  info: Record<string, unknown> | null;
};

const short = (v: unknown, max = 60): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/**
 * The card as the bank masks it: first 6 and last 4 digits. If a number ever came unmasked, hide the middle
 * ourselves, so a full card number is never stored.
 */
export const safeMask = (pan: unknown): string | null => {
  if (typeof pan !== 'string') return null;
  const s = pan.replace(/\s+/g, '');
  const digits = s.replace(/\D/g, '');
  if (digits.length < 4) return null;
  if (/[^\d]/.test(s) && digits.length <= 10) return s.slice(0, 24);
  return digits.length >= 10 ? digits.slice(0, 6) + '*'.repeat(Math.max(2, digits.length - 10)) + digits.slice(-4) : '*'.repeat(6) + digits.slice(-4);
};

/** Everything the bank says about the payment, with the card number only in masked form. */
export const cardDetails = (a: InvoiceAnswer | null | undefined): CardDetails => {
  const p = a?.paymentInfo;
  const mask = safeMask(p?.maskedPan);
  const last4 = mask ? (mask.match(/(\d{4})$/)?.[1] ?? null) : null;
  const info: Record<string, unknown> = {};
  if (p) for (const [k, v] of Object.entries(p)) if (k !== 'maskedPan' && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) info[k] = typeof v === 'string' ? v.slice(0, 200) : v;
  if (mask) info.maskedPan = mask;
  for (const k of ['status', 'failureReason', 'errCode', 'amount', 'finalAmount', 'ccy', 'createdDate', 'modifiedDate'] as const) {
    const v = a?.[k];
    if (typeof v === 'string' || typeof v === 'number') info[k] = typeof v === 'string' ? v.slice(0, 200) : v;
  }
  return {
    mask, last4,
    system: short(p?.paymentSystem, 20)?.toLowerCase() ?? null,
    method: short(p?.paymentMethod, 20)?.toLowerCase() ?? null,
    bank: short(p?.bank),
    country: short(p?.country, 10),
    info: Object.keys(info).length ? info : null,
  };
};
