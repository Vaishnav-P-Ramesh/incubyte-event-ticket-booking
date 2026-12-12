import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import { z } from 'zod';
import type { User } from './auth';
import { HttpError, validate } from './http';

type BookingRow = {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalMinor: number;
  bookedAt: number;
  status: 'confirmed' | 'cancelled';
  eventCode: string;
  eventName: string;
  venue: string;
  startsAt: number;
  deletedAt: number | null;
};

const ticketsSchema = z.object({ tickets: z.number().int().positive() });
const selectBooking = `
  SELECT b.id, b.user_id AS userId, b.event_id AS eventId, b.tickets,
    b.total_minor AS totalMinor, b.booked_at AS bookedAt, b.status,
    e.code AS eventCode, e.name AS eventName, e.venue, e.starts_at AS startsAt,
    e.deleted_at AS deletedAt
  FROM bookings b JOIN events e ON e.id = b.event_id
`;

export function initializeBookings(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      event_id TEXT NOT NULL REFERENCES events(id),
      tickets INTEGER NOT NULL CHECK (tickets > 0),
      unit_minor INTEGER NOT NULL CHECK (unit_minor >= 0),
      total_minor INTEGER NOT NULL CHECK (total_minor = unit_minor * tickets),
      booked_at INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('confirmed', 'cancelled'))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS booking_user_date ON bookings (user_id, booked_at DESC);
    CREATE INDEX IF NOT EXISTS confirmed_event_bookings ON bookings (event_id) WHERE status = 'confirmed';
  `);
}

function bookingResponse(row: BookingRow) {
  return {
    id: row.id,
    userId: row.userId,
    eventId: row.eventId,
    tickets: row.tickets,
    totalPrice: row.totalMinor / 100,
    bookedAt: new Date(row.bookedAt).toISOString(),
    status: row.status,
    event: {
      id: row.eventId,
      code: row.eventCode,
      name: row.eventName,
      venue: row.venue,
      startsAt: new Date(row.startsAt).toISOString(),
      deleted: row.deletedAt !== null,
    },
  };
}

// Acquire the SQLite writer lock before reading inventory or booking state.
function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function bookingRoutes(db: DatabaseSync, now: () => number) {
  const events = Router();
  const bookings = Router();
  const findBooking = db.prepare(`${selectBooking} WHERE b.id = ?`);

  events.post('/:id/book', (request, response) => {
    const { tickets } = validate(ticketsSchema, request.body);
    const eventId = request.params.id;
    const user = response.locals.user as User;
    const booking = transaction(db, () => {
      const event = db.prepare(`
        SELECT starts_at AS startsAt, price_minor AS price, available_seats AS availableSeats
        FROM events WHERE id = ? AND deleted_at IS NULL
      `).get(eventId) as { startsAt: number; price: number; availableSeats: number } | undefined;
      if (!event) throw new HttpError(404, 'Event not found.');
      const bookedAt = now();
      if (event.startsAt <= bookedAt) throw new HttpError(409, 'This event has already started.');
      if (tickets > event.availableSeats) throw new HttpError(409, 'There are not enough seats available.');
      const total = event.price * tickets;
      if (!Number.isSafeInteger(total)) throw new HttpError(400, 'Booking total exceeds the supported limit.');

      const id = randomUUID();
      db.prepare('UPDATE events SET available_seats = available_seats - ? WHERE id = ?').run(tickets, eventId);
      db.prepare(`
        INSERT INTO bookings (id, user_id, event_id, tickets, unit_minor, total_minor, booked_at, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed')
      `).run(id, user.id, eventId, tickets, event.price, total, bookedAt);
      return bookingResponse(findBooking.get(id) as BookingRow);
    });
    response.status(201).json(booking);
  });

  bookings.get('/me', (_request, response) => {
    const user = response.locals.user as User;
    const rows = db.prepare(`${selectBooking} WHERE b.user_id = ? ORDER BY b.booked_at DESC, b.id`).all(user.id) as BookingRow[];
    response.json(rows.map(bookingResponse));
  });

  bookings.post('/:id/cancel', (request, response) => {
    const user = response.locals.user as User;
    const id = request.params.id;
    const cancelled = transaction(db, () => {
      const booking = findBooking.get(id) as BookingRow | undefined;
      if (!booking) throw new HttpError(404, 'Booking not found.');
      if (booking.userId !== user.id) throw new HttpError(403, 'Only the person who booked can cancel.');
      if (booking.status === 'cancelled') throw new HttpError(409, 'This booking is already cancelled.');
      if (booking.startsAt <= now()) throw new HttpError(409, 'Cancellation closes when the event starts.');

      db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(id);
      db.prepare('UPDATE events SET available_seats = available_seats + ? WHERE id = ?').run(booking.tickets, booking.eventId);
      return bookingResponse({ ...booking, status: 'cancelled' });
    });
    response.json(cancelled);
  });

  return { events, bookings };
}
