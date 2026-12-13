import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { cost, localDateTime, message, type Booking, type SessionRequest, type TicketEvent } from './api';
import type { EventAction } from './Events';
import { isDemoScreening } from '../shared/screenings';
import { isHiringEvent } from '../shared/hiring';
import { districtListing } from '../shared/district-events';
import { CinemaBooking } from './CinemaBooking';

export type Action = { kind: 'create' }
  | { kind: EventAction; event: TicketEvent }
  | { kind: 'cancel'; booking: Booking };

function EventFields({ event }: { event?: TicketEvent }) {
  return (
    <div className="event-fields">
      <label>Event name<input name="name" required maxLength={160} defaultValue={event?.name} /></label>
      <label>Event code<input name="code" required maxLength={160} defaultValue={event?.code} /></label>
      <label>Venue<input name="venue" required maxLength={160} defaultValue={event?.venue} /></label>
      <label>Category<input name="category" list="event-categories" required maxLength={160} defaultValue={event?.category} /></label>
      <datalist id="event-categories"><option>Concert</option><option>Conference</option><option>Sports</option><option>Theatre</option></datalist>
      <label>Date and time<input name="startsAt" type="datetime-local" required defaultValue={event && localDateTime(event.startsAt)} /></label>
      <label>Ticket price (₹)<input name="price" type="number" min="0" step="0.01" required defaultValue={event?.price} /></label>
      {!event && <label>Available seats<input name="availableSeats" type="number" min="0" step="1" required /></label>}
    </div>
  );
}

type ActionDialogProps = {
  action: Action; call: SessionRequest; onClose: () => void; onComplete: (notice: string, keepOpen?: boolean) => void;
};

export function ActionDialog(props: ActionDialogProps) {
  const { action, call, onClose, onComplete } = props;
  if (action.kind === 'book' && (isDemoScreening(action.event) || isHiringEvent(action.event))) {
    return <CinemaBooking event={action.event} hiring={isHiringEvent(action.event)} call={call} onClose={onClose} onComplete={onComplete} />;
  }
  return <StandardActionDialog {...props} />;
}

function StandardActionDialog({ action, call, onClose, onComplete }: ActionDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tickets, setTickets] = useState('1');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  let title: string;
  let submitLabel: string;
  let fields: ReactNode;
  const destructive = action.kind === 'delete' || action.kind === 'cancel';

  switch (action.kind) {
    case 'create':
      title = 'Add an event';
      submitLabel = 'Create event';
      fields = <EventFields />;
      break;
    case 'edit':
      title = 'Edit event';
      submitLabel = 'Save changes';
      fields = <EventFields event={action.event} />;
      break;
    case 'book':
      title = 'Book tickets';
      submitLabel = 'Confirm booking';
      fields = <>
        <p className="dialog-context">{action.event.name}</p>
        {districtListing(action.event.code) && <p className="field-hint">This demo reservation does not grant admission to the District event.</p>}
        <label>Tickets<input name="tickets" type="number" min="1" max={action.event.availableSeats} step="1" required value={tickets} onChange={event => setTickets(event.target.value)} /></label>
        <div className="dialog-total"><span>Total</span><strong>{cost(action.event.price * Number(tickets))}</strong></div>
      </>;
      break;
    case 'addSeats':
      title = 'Add seats';
      submitLabel = 'Add seats';
      fields = <>
        <p className="dialog-context">{action.event.name}</p>
        <label>Seats to add<input name="seats" type="number" min="1" step="1" required /></label>
      </>;
      break;
    case 'delete':
      title = 'Delete event';
      submitLabel = 'Delete event';
      fields = <p>Remove <strong>{action.event.name}</strong> from the event listings? Existing bookings stay in booking history.</p>;
      break;
    case 'cancel':
      title = 'Cancel your booking';
      submitLabel = 'Cancel booking';
      fields = <p>Return your tickets for <strong>{action.booking.event.name}</strong>? Your booking will be marked as cancelled.</p>;
      break;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError('');
    const data = new FormData(event.currentTarget);
    try {
      const eventPath = 'event' in action ? `/events/${action.event.id}` : '/events';
      switch (action.kind) {
        case 'create':
        case 'edit': {
          const body = {
            code: data.get('code'), name: data.get('name'), venue: data.get('venue'), category: data.get('category'),
            startsAt: new Date(String(data.get('startsAt'))).toISOString(), price: Number(data.get('price')),
            ...(action.kind === 'create' ? { availableSeats: Number(data.get('availableSeats')) } : {}),
          };
          await call(eventPath, { method: action.kind === 'create' ? 'POST' : 'PUT', body });
          onComplete(action.kind === 'create' ? 'Event created.' : 'Event details updated.');
          break;
        }
        case 'book':
          await call(`${eventPath}/book`, { method: 'POST', body: { tickets: Number(tickets) } });
          onComplete('Booking confirmed. Your tickets are in My bookings.');
          break;
        case 'addSeats':
          await call(`${eventPath}/add-seats`, { method: 'POST', body: { seats: Number(data.get('seats')) } });
          onComplete('Seats added.');
          break;
        case 'delete':
          await call(eventPath, { method: 'DELETE' });
          onComplete('Event deleted.');
          break;
        case 'cancel':
          await call(`/bookings/${action.booking.id}/cancel`, { method: 'POST' });
          onComplete('Booking cancelled.');
          break;
      }
    } catch (problem) {
      setError(message(problem));
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="dialog-title" onCancel={event => {
      event.preventDefault();
      if (!pending) onClose();
    }}>
      <h2 id="dialog-title">{title}</h2>
      <form className="field-stack" onSubmit={submit}>
        {fields}
        {error && <p className="notice error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="button secondary" type="button" disabled={pending} onClick={onClose}>
            {action.kind === 'cancel' ? 'Keep booking' : 'Close'}
          </button>
          <button className={`button ${destructive ? 'danger' : 'primary'}`} type="submit" disabled={pending}>
            {pending ? 'Please wait…' : submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
