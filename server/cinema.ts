import { maximumNumberedSeats, type SeatPlan } from '../shared/cinema.js';
import { isDemoScreening } from '../shared/screenings.js';
import { isHiringEvent } from '../shared/hiring.js';
import type { DatabaseQuery } from './database.js';
import { HttpError } from './http.js';

export function parseSeatNumbers(value: string): number[] {
  return value ? value.split(',').map(Number).sort((a, b) => a - b) : [];
}

export async function getSeatPlan(db: DatabaseQuery, eventId: string, now: number): Promise<SeatPlan> {
  const event = await db.first<{
    code: string; category: string; startsAt: number; priceMinor: number;
    availableSeats: number; confirmedTickets: number; assigned: string;
  }>(`
    SELECT e.code, e.category, e.starts_at AS startsAt, e.price_minor AS priceMinor,
      e.available_seats AS availableSeats,
      coalesce((SELECT sum(tickets) FROM bookings WHERE event_id = e.id AND status = 'confirmed'), 0) AS confirmedTickets,
      coalesce((
        SELECT group_concat(s.seat_number) FROM booking_seats s
        JOIN bookings b ON b.id = s.booking_id
        WHERE b.event_id = e.id AND b.status = 'confirmed'
      ), '') AS assigned
    FROM events e WHERE e.id = ? AND e.deleted_at IS NULL
  `, eventId);
  if (!event || !(isDemoScreening(event) || isHiringEvent(event))) {
    throw new HttpError(404, 'Numbered seating is unavailable for this event.');
  }
  if (event.startsAt <= now) throw new HttpError(409, 'This event has already started.');

  const { availableSeats } = event;
  const price = event.priceMinor / 100;
  const capacity = availableSeats + event.confirmedTickets;
  if (capacity > maximumNumberedSeats) return { capacity: 0, availableSeats, unavailable: [], price };

  const unavailable = new Set(parseSeatNumbers(event.assigned));
  // Earlier bookings without seat numbers still count against capacity.
  for (let seat = capacity; unavailable.size < event.confirmedTickets && seat > 0; seat -= 1) {
    unavailable.add(seat);
  }
  return { capacity, availableSeats, unavailable: [...unavailable].sort((a, b) => a - b), price };
}
