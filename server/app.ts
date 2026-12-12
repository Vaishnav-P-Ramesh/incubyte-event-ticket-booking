import express from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { authenticated, authRouter, initializeAccounts } from './auth';
import { errorHandler } from './http';
import { eventsRouter, initializeEvents } from './events';
import { bookingRoutes, initializeBookings } from './bookings';

export function createApp(db: DatabaseSync, secret: string, now: () => number = Date.now) {
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
  initializeAccounts(db);
  initializeEvents(db);
  initializeBookings(db);
  const requireUser = authenticated(db, secret);
  const booking = bookingRoutes(db, now);
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  app.use('/api/auth', authRouter(db, secret));
  app.use('/api/events', requireUser, eventsRouter(db, now), booking.events);
  app.use('/api/bookings', requireUser, booking.bookings);
  app.use(errorHandler);
  return app;
}
