import { useEffect, useRef, useState, type FormEvent } from 'react';
import { seatLabel, type SeatPlan } from '../shared/cinema';
import { hiringSeatsPerRow } from '../shared/hiring';
import { ApiError, cost, message, showDate, type SessionRequest, type TicketEvent } from './api';

export function CinemaBooking({ event, hiring, call, onClose, onComplete }: {
  event: TicketEvent; hiring: boolean; call: SessionRequest; onClose: () => void;
  onComplete: (notice: string, keepOpen?: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [plan, setPlan] = useState<SeatPlan | null>(null);
  const [seats, setSeats] = useState<number[]>([]);
  const [quantity, setQuantity] = useState('1');
  const [review, setReview] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const path = `/events/${event.id}`;

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    call<SeatPlan>(`${path}/seats`, { signal: controller.signal }).then(
      next => {
        if (controller.signal.aborted) return;
        setPlan(next);
        setSeats(previous => previous.filter(seat => seat <= next.capacity && !next.unavailable.includes(seat)));
      },
      problem => {
        if (controller.signal.aborted) return;
        setLoadFailed(true);
        setError(message(problem));
      },
    );
    return () => controller.abort();
  }, [call, path, refresh]);

  function reload() {
    setPlan(null);
    setLoadFailed(false);
    setRefresh(value => value + 1);
  }

  const tickets = plan?.capacity ? seats.length : Number(quantity);
  const ready = !!plan && Number.isInteger(tickets) && tickets > 0 && tickets <= plan.availableSeats;
  const labelFor = (seat: number) => seatLabel(seat, hiring ? hiringSeatsPerRow : undefined);
  const selectedLabels = seats.map(labelFor).join(', ');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ready || pending) return;
    setError('');
    setConfirmation('');
    if (!review) {
      setReview(true);
      heading.current?.focus();
      return;
    }
    setPending(true);
    try {
      await call(`${path}/book`, {
        method: 'POST',
        body: { tickets, ...(plan.capacity ? { seatNumbers: seats } : {}) },
      });
      const notice = 'Booking confirmed. Your tickets are in My bookings.';
      if (hiring) {
        setPlan(current => current && ({
          ...current,
          availableSeats: current.availableSeats - tickets,
          unavailable: [...current.unavailable, ...seats],
        }));
        setSeats([]);
        setReview(false);
        setConfirmation(notice);
        setRefresh(value => value + 1);
        heading.current?.focus();
      }
      onComplete(notice, hiring);
    } catch (problem) {
      setError(message(problem));
      if (problem instanceof ApiError && problem.status === 409) {
        setReview(false);
        reload();
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog className={hiring ? 'cinema-dialog hiring-dialog' : 'cinema-dialog'} ref={dialog} aria-labelledby="cinema-heading" onCancel={e => {
      e.preventDefault();
      if (!pending) onClose();
    }}>
      <div className="cinema-heading">
        <div>
          <h2 id="cinema-heading" tabIndex={-1} ref={heading}>{review ? 'Review your booking' : 'Choose your seats'}</h2>
          <p className="cinema-show"><strong>{event.name}</strong> · {event.venue} · <time dateTime={event.startsAt}>{showDate(event.startsAt)}</time></p>
        </div>
      </div>
      <form className="field-stack" onSubmit={submit}>
        {!plan && !loadFailed && <p role="status">Loading the seating plan…</p>}
        {confirmation && <p role="status" className="notice">{confirmation}</p>}
        {plan && plan.availableSeats === 0 && <p role="status">This event is sold out.</p>}
        {plan && !review && plan.capacity > 0 && (
          <div className={hiring ? 'hiring-auditorium' : 'cinema-auditorium'} role="group" aria-label={hiring ? 'Hiring seat map' : 'Cinema seat map'}>
            {!hiring && <div className="cinema-screen">Screen</div>}
            <div className={hiring ? 'hiring-table' : undefined}>
              {hiring && <img src="/hiring-table.png" alt="" width={1774} height={887} />}
              <div className={hiring ? 'hiring-seat-grid' : 'cinema-seat-grid'}>
              {Array.from({ length: plan.capacity }, (_, index) => index + 1).map(seat => {
                const selected = seats.includes(seat);
                const taken = plan.unavailable.includes(seat);
                return <button key={seat} className="cinema-seat" type="button" aria-label={`Seat ${labelFor(seat)}${hiring && taken ? ', booked' : ''}`}
                  aria-pressed={selected} disabled={taken} onClick={() => setSeats(previous =>
                    selected ? previous.filter(value => value !== seat) : [...previous, seat].sort((a, b) => a - b)
                  )}>
                  {hiring && taken && <span aria-hidden="true">×</span>}{labelFor(seat)}
                </button>;
              })}
              </div>
            </div>
            <div className="cinema-legend"><span>Available</span><span>Selected</span><span>{hiring ? 'Booked' : 'Unavailable'}</span></div>
          </div>
        )}
        {plan && !review && !plan.capacity && plan.availableSeats > 0 && (
          <label>Tickets<input type="number" min="1" max={plan.availableSeats} value={quantity}
            onChange={e => setQuantity(e.target.value)} required /></label>
        )}
        {plan && review && <dl className="cinema-review">
          <div><dt>Tickets</dt><dd>{tickets}</dd></div>
          {selectedLabels && <div><dt>Seats</dt><dd>{selectedLabels}</dd></div>}
          <div><dt>Price per ticket</dt><dd>{cost(plan.price)}</dd></div>
        </dl>}
        <p className="field-hint">{hiring ? 'Eventline demo. No job application is submitted.' : 'This is a demo reservation. It does not provide admission to a cinema.'}</p>
        {error && <p className="notice error" role="alert">{error}</p>}
        <div className="cinema-footer">
          <div><span>Total</span><strong>{cost((plan?.price ?? event.price) * (ready ? tickets : 0))}</strong></div>
          <div className="dialog-actions">
            <button type="button" className="button secondary" disabled={pending} onClick={review ? () => {
              setReview(false);
              heading.current?.focus();
            } : onClose}>{review ? 'Change selection' : 'Close'}</button>
            {loadFailed
              ? <button type="button" className="button primary" onClick={() => { setError(''); reload(); }}>Try again</button>
              : <button type="submit" className="button primary" disabled={!ready || pending}>
                {pending ? 'Booking…' : review ? 'Confirm booking' : 'Review booking'}
              </button>}
          </div>
        </div>
      </form>
    </dialog>
  );
}
