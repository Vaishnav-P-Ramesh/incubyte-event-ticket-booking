import { useEffect, useRef, useState, type ReactNode } from 'react';
import { sampleRegistrations } from '../shared/hiring';
import { cost, request, showDate, type TicketEvent } from './api';
import './hiring.css';

export function IncubyteLogo() {
  return <img className="incubyte-logo" src="/incubyte-logo.svg" alt="Incubyte logo" width={227} height={62} />;
}

export function FeaturedHiring({ onPick }: { onPick: (event: TicketEvent) => void }) {
  const [event, setEvent] = useState<TicketEvent | null>(null);
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    request<TicketEvent | null>('/featured-hiring', { signal: controller.signal }).then(setEvent, () => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (event && window.location.hash === '#hiring') section.current?.scrollIntoView();
  }, [event]);

  if (!event) return null;

  return <HiringFeature event={event} onPick={() => onPick(event)} section={section} />;
}

export function HiringFeature({ event, onPick, section, signedIn = false, children }: {
  event: TicketEvent; onPick: () => void; section?: React.Ref<HTMLElement>; signedIn?: boolean; children?: ReactNode;
}) {
  return (
    <section ref={section} id="hiring" className={`hiring-feature${signedIn ? ' dashboard-hiring' : ''}`} aria-labelledby="hiring-heading">
      <div className="hiring-intro">
        <IncubyteLogo />
        <p className="hiring-kicker">Featured hiring event</p>
        <h2 id="hiring-heading">{event.name}</h2>
        <p>Reserve a place in this demo hiring session.</p>
        <ul className="hiring-details">
          <li>{event.venue}</li>
          <li><time dateTime={event.startsAt}>{showDate(event.startsAt)}</time></li>
          <li>{event.price === 0 ? 'Free' : cost(event.price)}</li>
        </ul>
      </div>
      <div className="hiring-pass">
        <dl className="hiring-stats">
          <div><dt>Sample registrations</dt><dd>{sampleRegistrations}</dd></div>
          <div><dt>Available seats</dt><dd className="hiring-availability" key={event.availableSeats}>{event.availableSeats.toLocaleString('en-IN')}</dd></div>
        </dl>
        <button type="button" className="button hiring-register" disabled={!event.availableSeats} onClick={onPick}
          aria-label={signedIn && event.availableSeats ? `Book ${event.name}` : undefined}>
          {event.availableSeats ? signedIn ? 'Book now' : 'Sign in to register' : 'Sold out'}
          {!!event.availableSeats && <span aria-hidden="true">↗</span>}
        </button>
        <p className="hiring-disclosure">Eventline demo. No job application is submitted.</p>
        {children}
      </div>
    </section>
  );
}
