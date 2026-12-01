import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { allowedOrigins } from './env.js';
import { errorHandler, notFoundHandler } from './errors.js';
import { classifyRouter } from './routes/classify.js';
import { healthRouter } from './routes/health.js';
import { invitationsRouter } from './routes/invitations.js';
import { meRouter } from './routes/me.js';
import { previewRouter } from './routes/preview.js';
import { runsRouter } from './routes/runs.js';
import { artifactsRouter } from './routes/artifacts.js';
import { membersRouter } from './routes/members.js';
import { dataRouter } from './routes/data.js';
import { contentRouter } from './routes/content.js';
import { insightsRouter } from './routes/insights.js';
import { syncRouter } from './routes/sync.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins().includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin not allowed: ${origin}`));
      },
      allowedHeaders: ['authorization', 'content-type', 'x-org-id', 'idempotency-key'],
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.use('/health', healthRouter);
  app.use('/v1', meRouter);
  app.use('/v1', classifyRouter);
  app.use('/v1', invitationsRouter);
  app.use('/v1', previewRouter);
  app.use('/v1', runsRouter);
  app.use('/v1', artifactsRouter);
  app.use('/v1', membersRouter);
  app.use('/v1', dataRouter);
  app.use('/v1', contentRouter);
  app.use('/v1', insightsRouter);
  app.use('/v1', syncRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
