import { useRef, useState, type FormEvent } from 'react';
import { cost, localDateTime, showDate, type TicketEvent } from './api';
import { MoviePoster, moviePoster } from './MoviePoster';
import { IncubyteLogo } from './FeaturedHiring';
import { hiringCategory, hiringEventCode, sampleRegistrations } from '../shared/hiring';
import { districtListing } from '../shared/district-events';
import { DistrictGallery } from './DistrictGallery';
import { districtMedia } from './districtMedia';

export type EventAction = 'book' | 'edit' | 'addSeats' | 'delete';

export function SearchEvents({ query, onSearch }: { query: string; onSearch: (query: string) => void }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const applied = new URLSearchParams(query);

  function closeWithQuery(value: string) {
    onSearch(value);
    setOpen(false);
    toggle.current?.focus();
  }

  function dateValue(field: string) {
    const value = applied.get(field);
    return value ? localDateTime(value).slice(0, 10) : '';
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    for (const [name, value] of fields) {
      if (typeof value === 'string' && value.trim()) params.set(name, value.trim());
    }
    for (const [field, time] of [['dateFrom', '00:00:00.000'], ['dateTo', '23:59:59.999']]) {
      if (params.has(field)) params.set(field, new Date(`${params.get(field)}T${time}`).toISOString());
    }
    closeWithQuery(params.toString());
  }

  return (
    <div className="event-filters">
      <button ref={toggle} className="button secondary filter-toggle" type="button"
        aria-expanded={open} aria-controls="event-filter-panel" onClick={() => setOpen(current => !current)}>
        {applied.size ? `Filters (${applied.size})` : 'Filters'}
      </button>
      <div id="event-filter-panel" hidden={!open}>
        <form key={query} className="filters" onSubmit={search} onReset={() => closeWithQuery('')} aria-label="Find events">
          <div className="filter-fields">
            <label className="search-name">Event name<input name="name" type="search" placeholder="Search by name" defaultValue={applied.get('name') ?? ''} /></label>
            <label>Venue<input name="venue" placeholder="Any venue" defaultValue={applied.get('venue') ?? ''} /></label>
            <label>Category<input name="category" placeholder="Any category" defaultValue={applied.get('category') ?? ''} /></label>
            <label>From date<input name="dateFrom" type="date" defaultValue={dateValue('dateFrom')} /></label>
            <label>To date<input name="dateTo" type="date" defaultValue={dateValue('dateTo')} /></label>
            <label>Min price<input name="minPrice" type="number" min="0" step="0.01" placeholder="₹0" defaultValue={applied.get('minPrice') ?? ''} /></label>
            <label>Max price<input name="maxPrice" type="number" min="0" step="0.01" placeholder="Any price" defaultValue={applied.get('maxPrice') ?? ''} /></label>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button className="button primary" type="submit">Search events</button>
            <button className="text-button" type="reset">Clear filters</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function categoryColor(category: string) {
  switch (category.toLowerCase()) {
    case 'concert': return 'violet';
    case 'cinema': return 'violet';
    case 'conference': return 'blue';
    case 'sports': return 'green';
    case 'theatre': return 'clay';
    case 'stand-up comedy': return 'clay';
    case 'convention': return 'blue';
    case 'dance': return 'violet';
    default: return 'green';
  }
}

export function EventCard({ event, now, admin, onAction }: {
  event: TicketEvent; now: number; admin: boolean; onAction: (action: EventAction) => void;
}) {
  const started = Date.parse(event.startsAt) <= now;
  const soldOut = event.availableSeats === 0;
  const poster = moviePoster(event);
  const district = districtListing(event.code);
  const hasGallery = Boolean(district && districtMedia[event.code]?.length);
  const hiring = event.code === hiringEventCode && event.category.toLowerCase() === hiringCategory.toLowerCase();
  return (
    <article className="event-card">
      <div className={`event-cover tone-${categoryColor(event.category)}${poster ? ' event-cover-poster' : ''}${hiring ? ' hiring-cover' : ''}${hasGallery ? ' event-cover-district' : ''}`}>
        {hasGallery ? <DistrictGallery code={event.code} title={event.name} category={event.category} /> : <>
          {hiring ? <IncubyteLogo /> : poster ? <MoviePoster poster={poster} /> : <span className="cover-pattern" aria-hidden="true" />}
          <span className="category">{event.category}</span>
        </>}
      </div>
      <div className="card-body">
        <time className="card-date" dateTime={event.startsAt}>{showDate(event.startsAt)}</time>
        <h3>{event.name}</h3>
        <p className="text-muted break-words">{event.venue}</p>
        {hiring && <p className="seat-count">Demo event · {sampleRegistrations} sample registrations</p>}
        {district && <div className="district-card-meta">
          <span className="seat-count">Eventline demo booking</span>
          <a className="text-button" href={`https://www.district.in/events/${district.listing}`}>View on District ↗</a>
        </div>}
        <div className="card-footer">
          <div><p className="price">{cost(event.price)}</p><p className="seat-count">{started ? 'Event started' : soldOut ? 'No seats left' : `${event.availableSeats.toLocaleString('en-IN')} ${event.availableSeats === 1 ? 'seat' : 'seats'} left`}</p></div>
          <button type="button" className="button primary book-button" disabled={started || soldOut}
            aria-label={started || soldOut ? undefined : `Book ${event.name}`} onClick={() => onAction('book')}>
            {started ? 'Closed' : soldOut ? 'Sold out' : 'Book'}
          </button>
        </div>
      </div>
      {admin && (
        <div className="card-admin">
          <button className="text-button" aria-label={`Edit ${event.name}`} onClick={() => onAction('edit')}>Edit</button>
          <button className="text-button" aria-label={`Add seats to ${event.name}`} onClick={() => onAction('addSeats')}>Add seats</button>
          <button className="text-button danger-text" aria-label={`Delete ${event.name}`} onClick={() => onAction('delete')}>Delete</button>
        </div>
      )}
    </article>
  );
}
