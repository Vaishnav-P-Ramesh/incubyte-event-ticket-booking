import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin } from './auth';
import { HttpError, validate } from './http';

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

const filterDate = z.union([z.iso.date().transform(value => Date.parse(value)), dateTime]);
const decimal = z.string().trim().regex(/^\d+(?:\.\d{1,2})?$/).transform(Number).pipe(price);
const filters = z.object({
  name: label.optional(),
  venue: label.optional(),
  category: label.optional(),
  dateFrom: filterDate.optional(),
  dateTo: filterDate.optional(),
  minPrice: decimal.optional(),
  maxPrice: decimal.optional(),
});

function eventResponse(event: EventRow) {
  return { ...event, startsAt: new Date(event.startsAt).toISOString(), price: event.price / 100 };
}

export function initializeEvents(db: DatabaseSync) {
  db.exec(`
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

export function eventsRouter(db: DatabaseSync, now: () => number) {
  const routes = Router();
  const byId = db.prepare(`SELECT ${fields} FROM events WHERE id = ? AND deleted_at IS NULL`);
  function requireEvent(id: string) {
    const row = byId.get(id) as EventRow | undefined;
    if (!row) throw new HttpError(404, 'Event not found.');
    return row;
  }

  routes.get('/', (_request, response) => {
    const rows = db.prepare(`
      SELECT ${fields} FROM events WHERE deleted_at IS NULL AND starts_at > ?
      ORDER BY starts_at, name, id
    `).all(now()) as EventRow[];
    response.json(rows.map(eventResponse));
  });

  routes.get('/search', (request, response) => {
    const query = validate(filters, request.query);
    const dateEnd = query.dateTo !== undefined && typeof request.query.dateTo === 'string'
      && request.query.dateTo.length === 10 ? query.dateTo + 86_399_999 : query.dateTo;
    if (query.dateFrom !== undefined && dateEnd !== undefined && query.dateFrom > dateEnd) {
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
      ['starts_at <= ?', dateEnd],
      ['price_minor >= ?', query.minPrice],
      ['price_minor <= ?', query.maxPrice],
    ] as const;
    const active = conditions.filter(([, value]) => value !== undefined);
    const where = ['deleted_at IS NULL', ...active.map(([sql]) => sql)].join(' AND ');
    const values = active.map(([, value]) => value as string | number);
    const rows = db.prepare(`
      SELECT ${fields} FROM events WHERE ${where} ORDER BY starts_at, name, id
    `).all(...values) as EventRow[];
    response.json(rows.map(eventResponse));
  });

  routes.post('/', requireAdmin, (request, response) => {
    const event = validate(createEvent, request.body);
    const id = randomUUID();
    const result = db.prepare(`
      INSERT INTO events (id, code, name, venue, category, starts_at, price_minor, available_seats)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(code) DO NOTHING
    `).run(id, event.code, event.name, event.venue, event.category, event.startsAt, event.price, event.availableSeats);
    if (result.changes === 0) throw new HttpError(409, 'That event code is already in use.');
    response.status(201).json(eventResponse(requireEvent(id)));
  });

  routes.put('/:id', requireAdmin, (request, response) => {
    const id = request.params.id;
    const event = validate(eventDetails, request.body);
    const result = db.prepare(`
      UPDATE OR IGNORE events
      SET code = ?, name = ?, venue = ?, category = ?, starts_at = ?, price_minor = ?
      WHERE id = ? AND deleted_at IS NULL
    `).run(event.code, event.name, event.venue, event.category, event.startsAt, event.price, id);
    const row = requireEvent(id);
    if (result.changes === 0) throw new HttpError(409, 'That event code is already in use.');
    response.json(eventResponse(row));
  });

  routes.delete('/:id', requireAdmin, (request, response) => {
    const result = db.prepare(`
      UPDATE events SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL
    `).run(now(), request.params.id);
    if (result.changes === 0) throw new HttpError(404, 'Event not found.');
    response.status(204).end();
  });

  routes.post('/:id/add-seats', requireAdmin, (request, response) => {
    const { seats } = validate(extraSeats, request.body);
    const id = request.params.id;
    const result = db.prepare(`
      UPDATE events SET available_seats = available_seats + ?
      WHERE id = ? AND deleted_at IS NULL AND available_seats <= ? - coalesce((
        SELECT sum(tickets) FROM bookings WHERE event_id = events.id AND status = 'confirmed'
      ), 0)
    `).run(seats, id, Number.MAX_SAFE_INTEGER - seats);
    const row = requireEvent(id);
    if (result.changes === 0) throw new HttpError(400, 'Total available seats exceed the supported limit.');
    response.json(eventResponse(row));
  });

  return routes;
}
