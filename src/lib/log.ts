/**
 * One JSON line per business event in the Render logs (order created, paid, ticket email sent, expired, refunded),
 * so sales can be followed live. Never personal data: no names, emails, phones; only order codes, sums, types, sources.
 */
export const logEvent = (event: string, data: Record<string, string | number | boolean | null | undefined> = {}): void => {
  if (process.env.NODE_ENV === 'test') return;
  console.log(JSON.stringify({ ...data, event, at: new Date().toISOString() }));
};
