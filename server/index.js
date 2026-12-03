import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { loadUser } from './auth.js';
import { seedCurriculum } from './seed.js';
import publicRoutes from './routes/public.js';
import accountRoutes from './routes/account.js';
import adminRoutes, { UPLOAD_DIR } from './routes/admin.js';
import { AUDIO_DIR } from './tts.js';

if (seedCurriculum()) console.log('✓ تمّت تهيئة المنهج الدراسي في قاعدة البيانات.');

const app = express();
app.set('trust proxy', 'loopback');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      'default-src': ["'self'"],
      'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      'font-src': ["'self'", 'https://fonts.gstatic.com'],
      'media-src': ["'self'", 'blob:'],
      'img-src': ["'self'", 'data:'],
    },
  },
}));
app.use(cookieParser());
app.use(express.json({ limit: '2mb' }));
app.use(loadUser);

// Simple CSRF guard: state-changing API calls must carry a custom header,
// which a cross-site form cannot send without a CORS preflight.
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method) && req.get('x-academy') !== '1') {
    return res.status(403).json({ error: 'طلب غير مسموح.' });
  }
  next();
});

app.use('/api', publicRoutes);
app.use('/api', accountRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', (_req, res) => res.status(404).json({ error: 'غير موجود.' }));

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d', fallthrough: false }));
app.use('/audio', express.static(AUDIO_DIR, { maxAge: '30d', immutable: true, fallthrough: false }));

const dist = path.join(import.meta.dirname, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get('/{*path}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, _req, res, _next) => {
  console.error(err);
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'الملف كبير جداً.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'بيانات غير صالحة.' });
  res.status(err.status || 500).json({ error: 'حدث خطأ غير متوقّع.' });
});

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => console.log(`الخادم يعمل على http://localhost:${port}`));
