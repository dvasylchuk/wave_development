import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { alert } from './lib/alert';
import adminRoutes from './routes/admin';
import legalRoutes from './routes/legal';
import publicRoutes, { PUBLIC_DIR } from './routes/public';
import scanRoutes from './routes/scan';
import webhookRoutes from './routes/webhook';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", 'https://fonts.googleapis.com', "'unsafe-inline'"],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org'], // map tiles for the venue map
      mediaSrc: ["'self'", 'blob:'],
      connectSrc: ["'self'"],
      frameAncestors: ["'none'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: null,
    },
  },
  crossOriginEmbedderPolicy: false,
}));
app.get('/health', (_req, res) => { res.json({ ok: true }); });
app.use(webhookRoutes); // raw body: before the JSON parser
app.use(express.json({ limit: '200kb' }));
app.use(cookieParser());
// Code, pages and images are revalidated on every load (a cheap 304 via ETag), so a deploy reaches everyone at once;
// a stale admin.js next to a fresh page left new tabs blank. Fonts keep a short cache.
app.use(express.static(PUBLIC_DIR, {
  index: false, maxAge: '10m',
  // Images too: a replaced poster or map (same file name) must show right away, not after the cache expires.
  setHeaders: (res, file) => { if (/\.(js|css|html|webmanifest|webp|jpe?g|png|svg)$/i.test(file)) res.setHeader('Cache-Control', 'no-cache'); },
}));
app.use(publicRoutes);
app.use(legalRoutes);
app.use(adminRoutes);
app.use(scanRoutes);
app.get('/admin', (_req, res) => res.sendFile(PUBLIC_DIR + '/admin/index.html'));
app.get('/scan', (_req, res) => res.sendFile(PUBLIC_DIR + '/scan/index.html'));
app.use((_req, res) => { res.status(404).sendFile(PUBLIC_DIR + '/404.html'); });
app.use((err: Error & { type?: string }, req: Request, res: Response, _next: NextFunction) => {
  if (err.type === 'entity.parse.failed') { res.status(400).json({ error: 'Bad JSON' }); return; }
  console.error(req.method, req.path, err);
  void alert(`Помилка сервера ${req.method} ${req.path}: ${err.message}`, 'err-' + req.path);
  res.status(500).json({ error: 'Щось пішло не так. Спробуй ще раз.' });
});
export default app;
