import { randomBytes } from 'crypto';

// Crockford-like alphabet without 0/O/1/I/L: easy to read aloud at the door.
const ALPHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const code = (len: number): string => {
  const b = randomBytes(len);
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHA[b[i] % ALPHA.length];
  return s;
};
/** Public order number (shown to the buyer). */
export const orderCode = () => code(6);
/** Ticket code in the QR: 14 chars ≈ 69 bits, not guessable. */
export const ticketCode = () => code(14);
/** Secret for the ticket page link. */
export const token = () => randomBytes(18).toString('base64url');
