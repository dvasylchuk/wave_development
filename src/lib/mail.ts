import { config } from '../config';

/** Email through Resend (https://resend.com). Without RESEND_API_KEY, mail is only logged (local dev, tests). */
export interface Mail { to: string; subject: string; html: string; text: string }
export const outbox: Mail[] = []; // tests read what would have been sent

export const sendMail = async (m: Mail): Promise<void> => {
  if (!config.RESEND_API_KEY) {
    outbox.push(m);
    if (config.NODE_ENV !== 'test') console.log(`[mail] to=${m.to} subject=${m.subject}`);
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: config.MAIL_FROM, to: [m.to], subject: m.subject, html: m.html, text: m.text, reply_to: config.CONTACT_EMAIL }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
};
