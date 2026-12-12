import { config } from '../config';
import { sendMail } from './mail';

/**
 * Alerts for the owner: payment received but tickets not sent, webhook failures, 5xx. Telegram bot first,
 * then email. Alerts never throw: a broken alert must not break a purchase.
 */
const recent = new Map<string, number>();
export const alert = async (text: string, key = text): Promise<void> => {
  const last = recent.get(key);
  if (last && Date.now() - last < 10 * 60_000) return; // the same alert at most once per 10 minutes
  recent.set(key, Date.now());
  console.error('[alert]', text);
  try {
    if (config.ALERT_TELEGRAM_BOT_TOKEN && config.ALERT_TELEGRAM_CHAT_ID) {
      await fetch(`https://api.telegram.org/bot${config.ALERT_TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: config.ALERT_TELEGRAM_CHAT_ID, text: `Wave: ${text}` }), signal: AbortSignal.timeout(10_000),
      });
    } else if (config.ALERT_EMAIL) {
      await sendMail({ to: config.ALERT_EMAIL, subject: 'Wave: увага', html: `<p>${text.replace(/</g, '&lt;')}</p>`, text });
    }
  } catch (e) { console.error('[alert] failed', e); }
};
