import express from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { authenticated, authRouter, initializeAccounts } from './auth';
import { errorHandler } from './http';
import { eventsRouter, initializeEvents } from './events';

export function createApp(db: DatabaseSync, secret: string, now: () => number = Date.now) {
  initializeAccounts(db);
  initializeEvents(db);
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  app.use('/api/auth', authRouter(db, secret));
  app.use('/api/events', authenticated(db, secret), eventsRouter(db, now));
  app.use(errorHandler);
  return app;
}
