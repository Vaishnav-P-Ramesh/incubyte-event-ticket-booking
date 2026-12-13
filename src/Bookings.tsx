import { cost, showDate, type Booking } from './api';
import { seatLabel } from '../shared/cinema';
import { hiringEventCode, hiringSeatsPerRow } from '../shared/hiring';

export function BookingList({ bookings, now, onCancel }: {
  bookings: Booking[]; now: number; onCancel: (booking: Booking) => void;
}) {
  if (!bookings.length) return <p className="empty">You haven’t booked any tickets yet.</p>;
  return (
    <ul className="booking-list">
      {bookings.map(booking => {
        const event = booking.event;
        const canCancel = booking.status === 'confirmed' && Date.parse(event.startsAt) > now;
        return (
          <li className="booking-row" key={booking.id}>
            <div className="booking-info">
              <h2>{event.name}</h2>
              <p>{event.venue} · <time dateTime={event.startsAt}>{showDate(event.startsAt)}</time></p>
              <p>Booked <time dateTime={booking.bookedAt}>{showDate(booking.bookedAt)}</time></p>
              {event.deleted && <p>This event has been removed from the listings.</p>}
            </div>
            <div className="booking-total">
              <span key={booking.status} className={`booking-status ${booking.status}`}>{booking.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}</span>
              <strong>{cost(booking.totalPrice)}</strong>
              <span>{booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'}</span>
              {booking.seatNumbers.length > 0 && <span>Seats {booking.seatNumbers.map(seat =>
                seatLabel(seat, event.code === hiringEventCode ? hiringSeatsPerRow : undefined)).join(', ')}</span>}
            </div>
            {canCancel && <button className="button secondary" onClick={() => onCancel(booking)}>Cancel booking</button>}
          </li>
        );
      })}
    </ul>
  );
}
