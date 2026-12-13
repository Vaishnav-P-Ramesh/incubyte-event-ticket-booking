import { randomUUID } from 'node:crypto';
import type { DatabaseQuery } from './database.js';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { requireAdmin } from './auth.js';
import { HttpError, validate } from './http.js';
import { cinemaCategory, demoScreeningCodePrefix, upcomingScreeningCodePrefix } from '../shared/screenings.js';
import { hiringCapacity, hiringCategory, hiringEventCode, isHiringEvent } from '../shared/hiring.js';

type EventRow = {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: number;
  price: number;
  availableSeats: number;
};

const fields = `
  id, code, name, venue, category, starts_at AS startsAt,
  price_minor AS price, available_seats AS availableSeats
`;
const label = z.string().trim().min(1).max(160);
const wholeSeats = z.number().int().nonnegative();
const price = z.number().nonnegative().refine(value => {
  const minor = Math.round(value * 100);
  return Number.isSafeInteger(minor) && minor / 100 === value;
}, 'Use a valid price with up to two decimal places.').transform(value => Math.round(value * 100));
const dateTime = z.iso.datetime({ offset: true }).transform(value => Date.parse(value));
const eventDetails = z.object({
  code: label.transform(value => value.toUpperCase()),
  name: label,
  venue: label,
  category: label,
  startsAt: dateTime,
  price,
});
const createEvent = eventDetails.extend({ availableSeats: wholeSeats });
const extraSeats = z.object({ seats: wholeSeats.positive() });

const calendarDate = z.iso.date().transform(value => Date.parse(value));
const decimal = z.string().trim().regex(/^\d+(?:\.\d{1,2})?$/).transform(Number).pipe(price);
const filters = z.object({
  name: label.optional(),
  venue: label.optional(),
  category: label.optional(),
  dateFrom: z.union([calendarDate, dateTime]).optional(),
  dateTo: z.union([calendarDate.transform(value => value + 86_399_999), dateTime]).optional(),
  minPrice: decimal.optional(),
  maxPrice: decimal.optional(),
});

function eventResponse(event: EventRow) {
  return { ...event, startsAt: new Date(event.startsAt).toISOString(), price: event.price / 100 };
}

export function featuredScreenings(db: DatabaseQuery, now: () => number): RequestHandler {
  return async (request, response) => {
    const section = validate(z.enum(['listed', 'upcoming']).default('listed'), request.query.section);
    const rows = await db.all<EventRow>(`
      SELECT ${fields} FROM events
      WHERE deleted_at IS NULL AND starts_at > ? AND code GLOB ? AND lower(category) = ?
        AND (code GLOB ?) = ?
      ORDER BY starts_at, name, id LIMIT 6
    `, now(), `${demoScreeningCodePrefix}*`, cinemaCategory.toLowerCase(),
    `${upcomingScreeningCodePrefix}*`, section === 'upcoming' ? 1 : 0);
    response.json(rows.map(eventResponse));
  };
}

export function featuredHiring(db: DatabaseQuery, now: () => number): RequestHandler {
  return async (_request, response) => {
    const event = await db.first<EventRow>(`
      SELECT ${fields} FROM events
      WHERE code = ? AND lower(category) = ? AND deleted_at IS NULL AND starts_at > ?
    `, hiringEventCode, hiringCategory.toLowerCase(), now());
    response.set('Cache-Control', 'no-store').json(event ? eventResponse(event) : null);
  };
}

export function initializeEvents(db: DatabaseQuery) {
  return db.script(`
    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      venue TEXT NOT NULL,
      category TEXT NOT NULL,
      starts_at INTEGER NOT NULL,
      price_minor INTEGER NOT NULL CHECK (price_minor >= 0),
      available_seats INTEGER NOT NULL CHECK (available_seats >= 0),
      deleted_at INTEGER
    ) STRICT;
    CREATE INDEX IF NOT EXISTS active_event_date ON events (starts_at) WHERE deleted_at IS NULL;
  `);
}

export function eventsRouter(db: DatabaseQuery, now: () => number) {
  const routes = Router();
  async function requireEvent(id: string) {
    const row = await db.first<EventRow>(`SELECT ${fields} FROM events WHERE id = ? AND deleted_at IS NULL`, id);
    if (!row) throw new HttpError(404, 'Event not found.');
    return row;
  }

  routes.get('/', async (_request, response) => {
    const rows = await db.all<EventRow>(`
      SELECT ${fields} FROM events WHERE deleted_at IS NULL AND starts_at > ?
      ORDER BY starts_at, name, id
    `, now());
    response.json(rows.map(eventResponse));
  });

  routes.get('/search', async (request, response) => {
    const query = validate(filters, request.query);
    if (query.dateFrom !== undefined && query.dateTo !== undefined && query.dateFrom > query.dateTo) {
      throw new HttpError(400, 'End date must be on or after the start date.');
    }
    if (query.minPrice !== undefined && query.maxPrice !== undefined && query.minPrice > query.maxPrice) {
      throw new HttpError(400, 'Maximum price must be at least the minimum price.');
    }

    const conditions = [
      ['instr(lower(name), lower(?)) > 0', query.name],
      ['instr(lower(venue), lower(?)) > 0', query.venue],
      ['lower(category) = lower(?)', query.category],
      ['starts_at >= ?', query.dateFrom],
      ['starts_at <= ?', query.dateTo],
      ['price_minor >= ?', query.minPrice],
      ['price_minor <= ?', query.maxPrice],
    ] as const;
    const active = conditions.filter(([, value]) => value !== undefined);
    const where = ['deleted_at IS NULL', ...active.map(([sql]) => sql)].join(' AND ');
    const values = active.map(([, value]) => value as string | number);
    const rows = await db.all<EventRow>(`
      SELECT ${fields} FROM events WHERE ${where} ORDER BY starts_at, name, id
    `, ...values);
    response.json(rows.map(eventResponse));
  });

  routes.post('/', requireAdmin, async (request, response) => {
    const event = validate(createEvent, request.body);
    if (event.code === hiringEventCode && (!isHiringEvent(event) || event.availableSeats !== hiringCapacity)) {
      throw new HttpError(400, 'The featured hiring event needs the Hiring category and 10 seats.');
    }
    const id = randomUUID();
    const row = await db.first<EventRow>(`
      INSERT INTO events (id, code, name, venue, category, starts_at, price_minor, available_seats)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(code) DO NOTHING
      RETURNING ${fields}
    `, id, event.code, event.name, event.venue, event.category, event.startsAt, event.price, event.availableSeats);
    if (!row) throw new HttpError(409, 'That event code is already in use.');
    response.status(201).json(eventResponse(row));
  });

  routes.put('/:id', requireAdmin, async (request, response) => {
    const id = request.params.id;
    const event = validate(eventDetails, request.body);
    if (event.code === hiringEventCode && !isHiringEvent(event)) {
      throw new HttpError(400, 'Keep the featured hiring event in the Hiring category.');
    }
    const row = await db.first<EventRow>(`
      UPDATE OR IGNORE events
      SET code = ?, name = ?, venue = ?, category = ?, starts_at = ?, price_minor = ?
      WHERE id = ? AND deleted_at IS NULL AND (code = ?) = (? = ?)
      RETURNING ${fields}
    `, event.code, event.name, event.venue, event.category, event.startsAt, event.price, id, hiringEventCode, event.code, hiringEventCode);
    if (!row) {
      const existing = await requireEvent(id);
      if (existing.code === hiringEventCode || event.code === hiringEventCode) {
        throw new HttpError(409, 'The featured hiring event code is reserved.');
      }
      throw new HttpError(409, 'That event code is already in use.');
    }
    response.json(eventResponse(row));
  });

  routes.delete('/:id', requireAdmin, async (request, response) => {
    const changes = await db.run(`
      UPDATE events SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL
    `, now(), request.params.id);
    if (changes === 0) throw new HttpError(404, 'Event not found.');
    response.status(204).end();
  });

  routes.post('/:id/add-seats', requireAdmin, async (request, response) => {
    const { seats } = validate(extraSeats, request.body);
    const id = request.params.id;
    const row = await db.first<EventRow>(`
      UPDATE events SET available_seats = available_seats + ?
      WHERE id = ? AND deleted_at IS NULL AND code != ? AND available_seats <= ? - coalesce((
        SELECT sum(tickets) FROM bookings WHERE event_id = events.id AND status = 'confirmed'
      ), 0)
      RETURNING ${fields}
    `, seats, id, hiringEventCode, Number.MAX_SAFE_INTEGER - seats);
    if (!row) {
      const existing = await requireEvent(id);
      if (existing.code === hiringEventCode) throw new HttpError(400, 'The hiring table has a fixed capacity of 10 seats.');
      throw new HttpError(400, 'Total available seats exceed the supported limit.');
    }
    response.json(eventResponse(row));
  });

  return routes;
}
