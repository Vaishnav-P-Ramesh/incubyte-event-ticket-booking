import { useCallback, useEffect, useState } from 'react';
import { ActionDialog, type Action } from './Actions';
import { ApiError, message, request, type Booking, type Session, type SessionRequest, type TicketEvent } from './api';
import { AuthScreen, Brand } from './AuthScreen';
import { BookingList } from './Bookings';
import { EventCard, SearchEvents } from './Events';
import { ThemeToggle } from './ThemeToggle';
import { HiringFeature } from './FeaturedHiring';
import { isHiringEvent } from '../shared/hiring';
import { districtListing } from '../shared/district-events';
import { isUpcomingScreening } from '../shared/screenings';

const sessionKey = 'eventline-session';

function getSession(): Session | null {
  try {
    const value = sessionStorage.getItem(sessionKey);
    if (value) {
      const stored = JSON.parse(value);
      if (typeof stored.token === 'string' && typeof stored.user?.email === 'string') return stored;
    }
  } catch {
    // The app can still sign in for this page load when browser storage is unavailable.
  }
  return null;
}

function changeStorage(session: Session | null) {
  try {
    if (session) sessionStorage.setItem(sessionKey, JSON.stringify(session));
    else sessionStorage.removeItem(sessionKey);
  } catch {
    // Session state is also kept in memory.
  }
}

function readPage() {
  return window.location.hash === '#bookings' ? 'bookings' : 'events';
}

function useResource<T>(call: SessionRequest, path: string | null, refresh: number) {
  const [result, setResult] = useState<{ path: string; data: T | null; error: string } | null>(null);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    setResult(null);
    call<T>(path, { signal: controller.signal }).then(
      data => { if (!controller.signal.aborted) setResult({ path, data, error: '' }); },
      error => { if (!controller.signal.aborted) setResult({ path, data: null, error: message(error) }); },
    );
    return () => controller.abort();
  }, [call, path, refresh]);
  return result?.path === path ? result : null;
}

export function App() {
  const [session, setSession] = useState(getSession);
  const [expired, setExpired] = useState(false);
  const [page, setPage] = useState(readPage);
  const [query, setQuery] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [time, setTime] = useState(Date.now);
  const [notice, setNotice] = useState('');
  const [action, setAction] = useState<Action | null>(null);

  useEffect(() => {
    function changePage() {
      setPage(readPage());
      setQuery('');
      setNotice('');
    }
    window.addEventListener('hashchange', changePage);
    return () => window.removeEventListener('hashchange', changePage);
  }, []);

  useEffect(() => {
    if (!session) return;
    setTime(Date.now());
    const timer = window.setInterval(() => setTime(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [session]);

  const call: SessionRequest = useCallback(async (path, options) => {
    try {
      return await request(path, { ...options, token: session?.token });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        changeStorage(null);
        setAction(null);
        setSession(null);
        setExpired(true);
      }
      throw error;
    }
  }, [session?.token]);

  const eventPath = query ? `/events/search?${query}` : '/events';
  const events = useResource<TicketEvent[]>(call, session && page === 'events' ? eventPath : null, refresh);
  const bookings = useResource<Booking[]>(call, session && page === 'bookings' ? '/bookings/me' : null, refresh);

  if (!session) return <AuthScreen expired={expired} onLogin={(newSession, selectedTitle) => {
    setExpired(false);
    setNotice('');
    setPage('events');
    setQuery(selectedTitle ? new URLSearchParams({ name: selectedTitle }).toString() : '');
    changeStorage(newSession);
    setSession(newSession);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }} />;

  const isAdmin = session.user.role === 'admin';
  const showingEvents = page === 'events';
  const resource = showingEvents ? events : bookings;
  const hiring = events?.data?.find(event => isHiringEvent(event) && Date.parse(event.startsAt) > time);
  const listedEvents = events?.data?.filter(event => event !== hiring && !districtListing(event.code) && !isUpcomingScreening(event)) ?? [];
  const upcomingMovies = events?.data?.filter(isUpcomingScreening) ?? [];
  const eventGroups = [
    { id: 'live-events', title: 'Live events and experiences', events: events?.data?.filter(event => districtListing(event.code)) ?? [] },
    { id: 'listed-events', title: upcomingMovies.length ? 'Listed events' : `${listedEvents.length} ${listedEvents.length === 1 ? 'event' : 'events'}`, events: listedEvents },
    { id: 'upcoming-events', title: 'Upcoming movies', events: upcomingMovies },
  ];

  return (
    <>
      <a className="skip-link" href="#main-content" onClick={event => {
        event.preventDefault();
        document.getElementById('main-content')?.focus();
      }}>Skip to content</a>
      <header className="site-header">
        <div className="shell header-inner">
          <a href="#events" className="brand-link" aria-label="Eventline events"><Brand /></a>
          <nav aria-label="Main navigation">
            <a href="#events" aria-current={showingEvents ? 'page' : undefined}>Events</a>
            <a href="#bookings" aria-current={!showingEvents ? 'page' : undefined}>My bookings</a>
          </nav>
          <div className="header-actions">
            <ThemeToggle />
            <button className="button secondary sign-out" onClick={() => {
              changeStorage(null);
              setSession(null);
              setQuery('');
              setNotice('');
              setAction(null);
              window.location.hash = '#events';
            }}>Sign out</button>
          </div>
        </div>
      </header>
      <main id="main-content" className="shell page" tabIndex={-1}>
        <section className={showingEvents ? 'events-heading' : 'page-hero'}>
          {!showingEvents && <div className="hero-tickets" aria-hidden="true"><span /><span /></div>}
          <h1>{showingEvents ? query ? 'Search results' : 'Events' : 'My bookings'}</h1>
          {showingEvents && isAdmin && <button className="button accent" onClick={() => setAction({ kind: 'create' })}>Add event</button>}
        </section>
        {notice && <p role="status" className="notice action-notice">{notice}</p>}
        {showingEvents && hiring && (
          <HiringFeature event={hiring} signedIn onPick={() => setAction({ kind: 'book', event: hiring })}>
            {isAdmin && <div className="hiring-admin">
              <button className="text-button" onClick={() => setAction({ kind: 'edit', event: hiring })}>Edit event</button>
              <button className="text-button" onClick={() => setAction({ kind: 'delete', event: hiring })}>Delete event</button>
            </div>}
          </HiringFeature>
        )}
        {showingEvents && <SearchEvents key={page} initialName={new URLSearchParams(query).get('name') ?? ''} onSearch={value => {
          setQuery(value);
          setRefresh(current => current + 1);
          setNotice('');
        }} />}
        {!resource && <p className="empty" role="status">Loading {showingEvents ? 'events' : 'bookings'}…</p>}
        {resource?.error && <div className="notice error action-notice" role="alert">
          <span>{resource.error}</span> <button className="text-button" onClick={() => setRefresh(current => current + 1)}>Retry</button>
        </div>}
        {showingEvents && events?.data && (
          <section className="event-results" aria-label="Event results">
            {events.data.length ? eventGroups.filter(group => group.events.length).map(group => (
              <section key={group.id} className="event-group" aria-labelledby={group.id}>
                <h2 id={group.id}>{group.title}</h2>
                <div className="event-grid">
                  {group.events.map(event => <EventCard key={event.id} event={event} now={time} admin={isAdmin} onAction={kind => setAction({ kind, event })} />)}
                </div>
              </section>
            )) : <p className="empty">{query ? 'No events match these filters.' : 'No upcoming events yet.'}</p>}
          </section>
        )}
        {!showingEvents && bookings?.data && <BookingList bookings={bookings.data} now={time} onCancel={booking => setAction({ kind: 'cancel', booking })} />}
      </main>
      {action && <ActionDialog action={action} call={call} onClose={() => setAction(null)} onComplete={(value, keepOpen) => {
        if (!keepOpen) setAction(null);
        setNotice(value);
        setRefresh(current => current + 1);
      }} />}
    </>
  );
}
