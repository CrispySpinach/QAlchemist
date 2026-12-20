import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { loadConfig } from './config/env.js';
import { normalizeOrigin, parseCorsOrigins } from './config/cors.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { me } from './modules/auth/auth.controller.js';
import { projectRouter } from './modules/projects/projects.routes.js';
import { reportRouter } from './modules/bug-reports/reports.routes.js';
import { evidenceRouter } from './modules/evidence/evidence.routes.js';
import { analysisRouter } from './modules/ai-analysis/analysis.routes.js';
import { plansUsageRouter } from './modules/plans-usage/plans-usage.routes.js';
import { billingRouter } from './modules/billing/billing.routes.js';
import { widgetRouter } from './modules/widget/widget.routes.js';
import { initializeStorageProvider } from './modules/evidence/storage/index.js';
import { authenticate, errorHandler } from './middleware/auth.js';
import { AppError } from './middleware/errors.js';

export function createApp() {
  const config = loadConfig();
  initializeStorageProvider(config);
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  const allowedOrigins = parseCorsOrigins(config.CORS_ORIGIN);
  app.use(cors((req, callback) => {
    // Public widget submissions are called from customers' own domains; their
    // per-project origin allowlist is enforced inside the widget route.
    if (req.path.startsWith('/api/public')) {
      callback(null, { origin: true, credentials: false });
      return;
    }
    const origin = req.headers.origin;
    if (!origin) {
      callback(null, { origin: true, credentials: true });
      return;
    }
    const normalized = normalizeOrigin(origin);
    callback(null, {
      origin: normalized !== null && allowedOrigins.includes(normalized),
      credentials: true,
    });
  }));
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/api/auth', authRouter);
  app.get('/api/me', authenticate, me);
  app.use('/api', reportRouter);
  app.use('/api', evidenceRouter);
  app.use('/api/projects', projectRouter);
  app.use('/api', analysisRouter);
  app.use('/api', plansUsageRouter);
  app.use('/api', billingRouter);
  app.use('/api', widgetRouter);
  app.use((_req, _res, next) => next(new AppError(404, 'NOT_FOUND', 'Route not found')));
  app.use(errorHandler);
  return app;
}

// Vercel's Express preset detects this file as the entry and requires a default
// exported Express app; local server.ts still calls createApp() explicitly.
const app = createApp();
export default app;
