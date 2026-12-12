import express from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { authenticated, authRouter, initializeAccounts } from './auth';
import { errorHandler } from './http';

export function createApp(db: DatabaseSync, secret: string, _now: () => number = Date.now) {
  initializeAccounts(db);
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  app.use('/api/auth', authRouter(db, secret));
  app.use('/api/events', authenticated(db, secret));
  app.use(errorHandler);
  return app;
}
