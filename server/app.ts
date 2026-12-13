import express from 'express';
import type { Database } from './database.js';
import { authenticated, authRouter, initializeAccounts } from './auth.js';
import { errorHandler } from './http.js';
import { eventsRouter, featuredHiring, featuredScreenings, initializeEvents } from './events.js';
import { bookingRoutes, initializeBookings } from './bookings.js';

export async function createApp(db: Database, secret: string, now: () => number = Date.now) {
  await db.transaction(async transaction => {
    await initializeAccounts(transaction);
    await initializeEvents(transaction);
    await initializeBookings(transaction);
  });
  const requireUser = authenticated(db, secret);
  const booking = bookingRoutes(db, now);
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  app.use('/api/auth', authRouter(db, secret));
  app.get('/api/featured-screenings', featuredScreenings(db, now));
  app.get('/api/featured-hiring', featuredHiring(db, now));
  app.use('/api/events', requireUser, eventsRouter(db, now), booking.events);
  app.use('/api/bookings', requireUser, booking.bookings);
  app.use(errorHandler);
  return app;
}
