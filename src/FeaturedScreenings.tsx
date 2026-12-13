import { useEffect, useState } from 'react';
import { districtMoviesUrl } from '../shared/screenings';
import { cost, request, showDate, type TicketEvent } from './api';
import { MoviePoster, moviePoster } from './MoviePoster';

export function FeaturedScreenings({ section, onPick }: {
  section: 'listed' | 'upcoming'; onPick: (event: TicketEvent) => void;
}) {
  const [screenings, setScreenings] = useState<TicketEvent[] | 'error' | null>(null);
  const upcoming = section === 'upcoming';
  const sectionId = upcoming ? 'upcoming-movies' : 'screenings';

  useEffect(() => {
    const controller = new AbortController();
    request<TicketEvent[]>(`/featured-screenings?section=${section}`, { signal: controller.signal }).then(
      events => { if (!controller.signal.aborted) setScreenings(events); },
      () => { if (!controller.signal.aborted) setScreenings('error'); },
    );
    return () => controller.abort();
  }, [section]);

  return (
    <section id={sectionId} className="landing-screenings" aria-labelledby={`${sectionId}-heading`} tabIndex={-1}>
      <div className="landing-section-heading">
        <h2 id={`${sectionId}-heading`}>{upcoming ? 'Upcoming movies' : 'Listed movies'}</h2>
        {upcoming
          ? <p>Preview the next lineup and reserve seats for future sample screenings.</p>
          : <p>Films and posters from <a href={districtMoviesUrl} target="_blank" rel="noreferrer">District</a>. Eventline uses sample dates, venues and prices.</p>}
      </div>
      {screenings === null && <p className="empty" role="status">Loading screenings…</p>}
      {screenings === 'error' && <p className="empty" role="alert">Screenings are temporarily unavailable.</p>}
      {screenings && screenings !== 'error' && (screenings.length ? (
        <div className="screening-grid">
          {screenings.map((event, index) => {
            const poster = moviePoster(event);
            return (
              <article className="screening-card" key={event.id}>
                {poster ? <MoviePoster poster={poster} />
                  : <div className={`screening-art screening-art-${index % 3}`} aria-hidden="true"><span /><span /></div>}
                <div className="screening-details">
                  <time dateTime={event.startsAt}>{showDate(event.startsAt)}</time>
                  <h3>{event.name}</h3>
                  <p>{event.venue}</p>
                  <div className="screening-cta">
                    <strong>{cost(event.price)}</strong>
                    <button className="button secondary" type="button" disabled={event.availableSeats === 0}
                      aria-label={event.availableSeats ? `Sign in to book ${event.name}` : undefined}
                      onClick={() => onPick(event)}>
                      {event.availableSeats ? 'Sign in to book' : 'Sold out'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : <p className="empty">No screenings are scheduled right now.</p>)}
    </section>
  );
}
