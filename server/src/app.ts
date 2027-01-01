import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env.js';
import { apiRateLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { authRouter } from './modules/auth/auth.router.js';
import { meRouter } from './modules/me/me.router.js';
import { paymentsRouter, plansRouter } from './modules/payments/payments.router.js';
import { syncRouter } from './modules/sync/sync.router.js';
import { documentsRouter } from './modules/documents/documents.router.js';
import { appVersionRouter } from './modules/app/app.router.js';
import { adminRouter } from './modules/admin/admin.router.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow requests with no Origin header (Android app, curl, server-to-server)
        if (!origin) {
          callback(null, true);
          return;
        }
        if (env.ADMIN_ORIGINS.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));

  // Health check
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // API v1
  const api = express.Router();
  api.use(apiRateLimiter);

  api.use('/auth', authRouter);
  api.use('/me', meRouter);
  api.use('/plans', plansRouter);
  api.use('/payments', paymentsRouter);
  api.use('/sync', syncRouter);
  api.use('/documents', documentsRouter);
  api.use('/app', appVersionRouter);
  api.use('/admin', adminRouter);

  app.use('/api/v1', api);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
