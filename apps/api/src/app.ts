import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { createRequireAuth, resolveJwtSecret } from './auth/jwt.js';
import {
  resolveCreatorMinViewers,
  resolveCreatorSharingEnabled,
  resolveSnapshotMaxAgeDays,
} from './config.js';
import type { AppDatabase } from './db/bootstrap.js';
import { createAuthRouter } from './routes/auth.js';
import { createCreatorRouter } from './routes/creator.js';
import { createSessionsRouter } from './routes/sessions.js';
import { createSharingRouter } from './routes/sharing.js';
import {
  createYouTubeOAuthVerifier,
  type CreatorChannelVerifier,
} from './services/creatorVerifier.js';

export interface AppConfig {
  db: AppDatabase;
  jwtSecret?: string;
  nodeEnv?: string;
  allowedOrigins?: string[];
  enableRateLimit?: boolean;
  creatorVerifier?: CreatorChannelVerifier;
  creatorMinViewers?: number;
  creatorSharingEnabled?: boolean;
  snapshotMaxAgeDays?: number;
}

export function createApp(config: AppConfig) {
  const app = express();
  const secretKey = resolveJwtSecret(config.jwtSecret, config.nodeEnv);
  const requireAuth = createRequireAuth(secretKey);
  const creatorMinViewers = resolveCreatorMinViewers(config.creatorMinViewers);
  const creatorSharingEnabled = resolveCreatorSharingEnabled(config.creatorSharingEnabled);
  const snapshotMaxAgeDays = resolveSnapshotMaxAgeDays(config.snapshotMaxAgeDays);

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        const allowed = config.allowedOrigins ?? [];
        if (
          allowed.includes(origin) ||
          origin.startsWith('chrome-extension://')
        ) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS'));
      },
      credentials: false,
    }),
  );
  app.use(express.json({ limit: '512kb' }));

  if (config.enableRateLimit !== false) {
    app.use(
      '/api/auth',
      rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 60,
        standardHeaders: true,
        legacyHeaders: false,
      }),
    );
    app.use(
      '/api/sessions',
      rateLimit({
        windowMs: 60 * 1000,
        max: 120,
        standardHeaders: true,
        legacyHeaders: false,
      }),
    );
  }

  const creatorVerifier = config.creatorVerifier ?? createYouTubeOAuthVerifier();

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'creatorpass-api',
      creatorSharingEnabled,
    });
  });

  app.use('/api/auth', createAuthRouter(config.db, secretKey, requireAuth));
  app.use('/api/sessions', requireAuth, createSessionsRouter(config.db, snapshotMaxAgeDays));
  app.use('/api/sharing', requireAuth, createSharingRouter(config.db, creatorSharingEnabled));
  app.use(
    '/api/creator',
    requireAuth,
    createCreatorRouter(config.db, creatorVerifier, creatorMinViewers, creatorSharingEnabled),
  );

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (config.nodeEnv === 'test') {
      console.error('API test error:', err);
    }
    const message = err instanceof Error && err.message === 'Origin not allowed by CORS'
      ? err.message
      : 'Internal server error';
    const status = message === 'Origin not allowed by CORS' ? 403 : 500;
    res.status(status).json({ error: message });
  });

  return app;
}
