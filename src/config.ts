import { z } from 'zod';

/** All configuration comes from environment variables (Render → Environment). Secrets never live in the repo. */
const bool = z.enum(['true', 'false']).default('false').transform((v) => v === 'true');
const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3070),
  /** Postgres connection. On Render: the internal URL of laso-db; the app creates and uses its own database `wave`. */
  DATABASE_URL: z.string().min(1),
  /** Database name Wave keeps its data in (created on first start if missing). */
  WAVE_DB_NAME: z.string().regex(/^[a-z_][a-z0-9_]*$/).default('wave'),
  DB_SSL: bool,
  /** Public origin, e.g. https://wavetickets.store (used in emails, QR codes, payment redirects). */
  PUBLIC_URL: z.string().url().default('http://localhost:3070'),
  JWT_SECRET: z.string().min(16),
  /** First owner account, created on start if no users exist. */
  OWNER_EMAIL: z.string().email().optional(),
  OWNER_PASSWORD: z.string().min(10).optional(),
  /** monobank acquiring token (X-Token) of the FOP that receives the money. */
  MONOBANK_TOKEN: z.string().optional(),
  MONOBANK_API_URL: z.string().url().default('https://api.monobank.ua'),
  /** Allows the fake payment provider (local dev and end-to-end tests only). */
  FAKE_PAYMENTS: bool,
  /** Resend API key and sender, e.g. "Next Wave Party <tickets@wavetickets.store>". */
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().default('Next Wave Party <tickets@wavetickets.store>'),
  /** Where alerts go: Telegram bot (preferred) and/or the owner email. */
  ALERT_TELEGRAM_BOT_TOKEN: z.string().optional(),
  ALERT_TELEGRAM_CHAT_ID: z.string().optional(),
  ALERT_EMAIL: z.string().email().optional(),
  /** Seller identification for the offer and footer (law requires it; shown small). */
  SELLER_NAME: z.string().default('ФОП [ПІБ]'),
  /** Optional: when empty, the legal pages leave these parts out. */
  SELLER_TAX_ID: z.string().default(''),
  SELLER_ADDRESS: z.string().default(''),
  CONTACT_EMAIL: z.string().default('hello@wavetickets.store'),
  CONTACT_TELEGRAM: z.string().default('@nextwave_party'),
  /** How long seats are held while the buyer pays. */
  HOLD_MINUTES: z.coerce.number().int().min(5).max(60).default(15),
});

export type Config = z.infer<typeof Env>;
export const config: Config = Env.parse(process.env);
if (config.NODE_ENV === 'production' && config.FAKE_PAYMENTS) throw new Error('FAKE_PAYMENTS must not be enabled in production');
export const isProd = config.NODE_ENV === 'production';
