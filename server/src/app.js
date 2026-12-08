import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { env, REPO_ROOT } from './config/env.js';
import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import roomsRouter from './routes/rooms.js';
import bookingsRouter from './routes/bookings.js';
import waitlistRouter from './routes/waitlist.js';
import notificationsRouter from './routes/notifications.js';
import timeRouter from './routes/time.js';
import staffRouter from './routes/staff.js';
import { maybeSweep } from './middleware/maybeSweep.js';
import { apiNotFound, errorHandler } from './middleware/errorHandler.js';

export const CLIENT_DIST = path.join(REPO_ROOT, 'client', 'dist');

export function createApp() {
  const app = express();

  app.set('trust proxy', 1); // Render sits behind a proxy: needed for secure cookies and rate limiting
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          // QR images are served as data:/blob: URLs; everything else is same-origin.
          'img-src': ["'self'", 'data:', 'blob:'],
        },
      },
    }),
  );
  if (!env.isTest) app.use(morgan(env.isProd ? 'tiny' : 'dev'));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // ---- API ----
  const api = express.Router();
  api.use(healthRouter);
  api.use(timeRouter); // also before the sweep: every open page polls /time in demo mode
  api.use(maybeSweep); // after /health: Render's health checks shouldn't depend on the sweep
  api.use('/auth', authRouter);
  api.use('/rooms', roomsRouter);
  api.use('/bookings', bookingsRouter);
  api.use('/waitlist', waitlistRouter);
  api.use('/notifications', notificationsRouter);
  api.use('/staff', staffRouter);
  api.use(apiNotFound);
  app.use('/api', api);

  // ---- SPA (production build) ----
  // In development Vite serves the client on :5173 and proxies /api here.
  if (fs.existsSync(path.join(CLIENT_DIST, 'index.html'))) {
    app.use(express.static(CLIENT_DIST, { index: false, maxAge: env.isProd ? '1h' : 0 }));
    // Any other GET falls back to index.html so client-side routes survive a refresh.
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      res.sendFile(path.join(CLIENT_DIST, 'index.html'));
    });
  } else if (env.isProd) {
    console.warn(`[app] ${CLIENT_DIST} not found. Run "npm run build" first.`);
  }

  app.use(errorHandler);
  return app;
}
