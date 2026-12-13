import { createVerify } from 'crypto';
import { config } from '../config';

/**
 * monobank internet acquiring: https://monobank.ua/api-docs/acquiring
 * Amounts in kopiykas, currency 980. Auth header X-Token. Webhooks are signed (ECDSA SHA-256, header X-Sign);
 * the public key comes from GET /api/merchant/pubkey. We never trust a webhook body: after the signature check
 * we always re-read the invoice status from the API.
 */
export class MonobankError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
export const setFetch = (f: Fetch) => { fetchImpl = f; };

const call = async <T>(path: string, init: { method?: 'GET' | 'POST'; body?: unknown } = {}): Promise<T> => {
  if (!config.MONOBANK_TOKEN) throw new MonobankError(0, 'MONOBANK_TOKEN is not set');
  const res = await fetchImpl(config.MONOBANK_API_URL.replace(/\/$/, '') + path, {
    method: init.method ?? 'GET',
    headers: { 'X-Token': config.MONOBANK_TOKEN, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) throw new MonobankError(res.status, data.errText ?? `monobank ${res.status}`);
  return data as T;
};

import type { InvoiceAnswer } from '../domain/payment';

export type InvoiceStatus = 'created' | 'processing' | 'hold' | 'success' | 'failure' | 'reversed' | 'expired';

export const createInvoice = async (o: {
  amountUah: number; reference: string; destination: string; redirectUrl: string; webhookUrl: string; validitySec: number;
  basket: { name: string; qty: number; sum: number }[];
}) => {
  const r = await call<{ invoiceId: string; pageUrl: string }>('/api/merchant/invoice/create', {
    method: 'POST',
    body: {
      amount: o.amountUah * 100, ccy: 980,
      merchantPaymInfo: { reference: o.reference, destination: o.destination,
        basketOrder: o.basket.map((b) => ({ name: b.name, qty: b.qty, sum: b.sum * 100, unit: 'шт.', code: b.name.slice(0, 64) })) },
      redirectUrl: o.redirectUrl, webHookUrl: o.webhookUrl, validity: o.validitySec, paymentType: 'debit',
    },
  });
  return { invoiceId: r.invoiceId, pageUrl: r.pageUrl };
};

export const invoiceStatus = (invoiceId: string) =>
  call<InvoiceAnswer & { invoiceId: string; status: InvoiceStatus; amount: number; reference?: string }>(`/api/merchant/invoice/status?invoiceId=${encodeURIComponent(invoiceId)}`);

/** Full refund of a successful payment. */
export const cancelInvoice = (invoiceId: string, extRef: string) =>
  call<{ status: string }>('/api/merchant/invoice/cancel', { method: 'POST', body: { invoiceId, extRef } });

/** Invalidate an unpaid invoice so it can no longer be paid. */
export const removeInvoice = (invoiceId: string) =>
  call<unknown>('/api/merchant/invoice/remove', { method: 'POST', body: { invoiceId } });

let pubKey: { key: string; at: number } | null = null;
export const getPubKey = async (force = false): Promise<string> => {
  // A forced refresh (unknown signature) at most once per 5 minutes, so junk requests can't flood monobank.
  const age = pubKey ? Date.now() - pubKey.at : Infinity;
  if (pubKey && (force ? age < 5 * 60_000 : age < 24 * 3600_000)) return pubKey.key;
  const r = await call<{ key: string }>('/api/merchant/pubkey');
  pubKey = { key: r.key, at: Date.now() };
  return r.key;
};

export const verifyWith = (pubKeyBase64: string, rawBody: Buffer, xSignBase64: string): boolean => {
  try {
    const v = createVerify('SHA256');
    v.update(rawBody);
    v.end();
    return v.verify(Buffer.from(pubKeyBase64, 'base64').toString('utf8'), Buffer.from(xSignBase64, 'base64'));
  } catch { return false; }
};

/** Check X-Sign; if the key was rotated, fetch it again once. */
export const verifyWebhook = async (rawBody: Buffer, xSign: string | undefined): Promise<boolean> => {
  if (!xSign) return false;
  if (verifyWith(await getPubKey(), rawBody, xSign)) return true;
  return verifyWith(await getPubKey(true), rawBody, xSign);
};
