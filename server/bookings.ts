import { randomUUID } from 'node:crypto';
import type { Database, DatabaseQuery } from './database.js';
import { Router } from 'express';
import { z } from 'zod';
import type { User } from './auth.js';
import { HttpError, validate } from './http.js';
import { maximumNumberedSeats } from '../shared/cinema.js';
import { getSeatPlan, parseSeatNumbers } from './cinema.js';
import { isHiringEvent } from '../shared/hiring.js';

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
  assignedSeats: string;
};

const ticketsSchema = z.object({
  tickets: z.number().int().positive(),
  seatNumbers: z.array(z.number().int().min(1).max(maximumNumberedSeats)).min(1).max(maximumNumberedSeats).optional(),
}).refine(({ tickets, seatNumbers }) => !seatNumbers
  || (seatNumbers.length === tickets && new Set(seatNumbers).size === tickets),
{ path: ['seatNumbers'], message: 'Choose one distinct seat for each ticket.' });
const selectBooking = `
  SELECT b.id, b.user_id AS userId, b.event_id AS eventId, b.tickets,
    b.total_minor AS totalMinor, b.booked_at AS bookedAt, b.status,
    e.code AS eventCode, e.name AS eventName, e.venue, e.starts_at AS startsAt,
    e.deleted_at AS deletedAt,
    coalesce((SELECT group_concat(seat_number) FROM booking_seats WHERE booking_id = b.id), '') AS assignedSeats
  FROM bookings b JOIN events e ON e.id = b.event_id
`;

export function initializeBookings(db: DatabaseQuery) {
  return db.script(`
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
    CREATE TABLE IF NOT EXISTS booking_seats (
      booking_id TEXT NOT NULL REFERENCES bookings(id),
      seat_number INTEGER NOT NULL CHECK (seat_number > 0),
      PRIMARY KEY (booking_id, seat_number)
    ) STRICT;
  `);
}

function bookingResponse(row: BookingRow) {
  return {
    id: row.id,
    userId: row.userId,
    eventId: row.eventId,
    tickets: row.tickets,
    seatNumbers: parseSeatNumbers(row.assignedSeats),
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

export function bookingRoutes(db: Database, now: () => number) {
  const events = Router();
  const bookings = Router();
  const findBooking = (connection: DatabaseQuery, id: string) =>
    connection.first<BookingRow>(`${selectBooking} WHERE b.id = ?`, id);

  events.get('/:id/seats', async (request, response) => {
    response.set('Cache-Control', 'no-store').json(await getSeatPlan(db, request.params.id, now()));
  });

  events.post('/:id/book', async (request, response) => {
    const { tickets, seatNumbers: requestedSeats } = validate(ticketsSchema, request.body);
    const eventId = request.params.id;
    const user = response.locals.user as User;
    const booking = await db.transaction(async transaction => {
      const event = await transaction.first<{ code: string; category: string; startsAt: number; price: number; availableSeats: number }>(`
        SELECT code, category, starts_at AS startsAt, price_minor AS price, available_seats AS availableSeats
        FROM events WHERE id = ? AND deleted_at IS NULL
      `, eventId);
      if (!event) throw new HttpError(404, 'Event not found.');
      const bookedAt = now();
      if (event.startsAt <= bookedAt) throw new HttpError(409, 'This event has already started.');
      if (tickets > event.availableSeats) throw new HttpError(409, 'There are not enough seats available.');
      let seatNumbers = requestedSeats;
      if (seatNumbers || isHiringEvent(event)) {
        const plan = await getSeatPlan(transaction, eventId, bookedAt);
        seatNumbers ??= Array.from({ length: plan.capacity }, (_, index) => index + 1)
          .filter(seat => !plan.unavailable.includes(seat)).slice(0, tickets);
        if (seatNumbers.some(seat => seat > plan.capacity)) throw new HttpError(400, 'Choose seats within the numbered layout.');
        if (seatNumbers.some(seat => plan.unavailable.includes(seat))) {
          throw new HttpError(409, 'Some selected seats are no longer available. Choose again.');
        }
      }
      const total = event.price * tickets;
      if (!Number.isSafeInteger(total)) throw new HttpError(400, 'Booking total exceeds the supported limit.');

      const id = randomUUID();
      await transaction.run('UPDATE events SET available_seats = available_seats - ? WHERE id = ?', tickets, eventId);
      await transaction.run(`
        INSERT INTO bookings (id, user_id, event_id, tickets, unit_minor, total_minor, booked_at, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed')
      `, id, user.id, eventId, tickets, event.price, total, bookedAt);
      if (seatNumbers) {
        const values = seatNumbers.map(() => '(?, ?)').join(', ');
        await transaction.run(
          `INSERT INTO booking_seats (booking_id, seat_number) VALUES ${values}`,
          ...seatNumbers.flatMap(seat => [id, seat]),
        );
      }
      const created = await findBooking(transaction, id);
      if (!created) throw new Error('The booking could not be read within its transaction.');
      return bookingResponse(created);
    });
    response.status(201).json(booking);
  });

  bookings.get('/me', async (_request, response) => {
    const user = response.locals.user as User;
    const rows = await db.all<BookingRow>(`${selectBooking} WHERE b.user_id = ? ORDER BY b.booked_at DESC, b.id`, user.id);
    response.json(rows.map(bookingResponse));
  });

  bookings.post('/:id/cancel', async (request, response) => {
    const user = response.locals.user as User;
    const id = request.params.id;
    const cancelled = await db.transaction(async transaction => {
      const booking = await findBooking(transaction, id);
      if (!booking) throw new HttpError(404, 'Booking not found.');
      if (booking.userId !== user.id) throw new HttpError(403, 'Only the person who booked can cancel.');
      if (booking.status === 'cancelled') throw new HttpError(409, 'This booking is already cancelled.');
      if (booking.startsAt <= now()) throw new HttpError(409, 'Cancellation closes when the event starts.');

      await transaction.run("UPDATE bookings SET status = 'cancelled' WHERE id = ?", id);
      await transaction.run('UPDATE events SET available_seats = available_seats + ? WHERE id = ?', booking.tickets, booking.eventId);
      return bookingResponse({ ...booking, status: 'cancelled' });
    });
    response.json(cancelled);
  });

  return { events, bookings };
}
