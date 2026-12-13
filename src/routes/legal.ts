import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { config } from '../config';
import { PUBLIC_DIR } from './public';

/** Legal pages are templates: seller details come from the environment, not from the repo. */
const PAGES = ['offer', 'refunds', 'privacy', 'contacts'];
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const router = Router();
router.get('/legal/:page', (req, res) => {
  const p = String(req.params.page);
  if (!PAGES.includes(p)) { res.status(404).end(); return; }
  const vars: Record<string, string> = {
    SELLER_NAME: config.SELLER_NAME, SELLER_TAX_ID: config.SELLER_TAX_ID, SELLER_ADDRESS: config.SELLER_ADDRESS,
    CONTACT_EMAIL: config.CONTACT_EMAIL, CONTACT_TELEGRAM: config.CONTACT_TELEGRAM, SITE: config.PUBLIC_URL,
  };
  // {{#KEY}}…{{/KEY}} is shown only when KEY is set (e.g. the tax id and address are optional).
  const body = fs.readFileSync(path.join(PUBLIC_DIR, 'legal', `${p}.html`), 'utf8')
    .replace(/\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_m, k: string, inner: string) => (vars[k]?.trim() ? inner : ''))
    .replace(/\{\{(\w+)\}\}/g, (_m, k: string) => esc(vars[k] ?? ''));
  res.type('html').send(body);
});
export default router;
