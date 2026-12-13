import { afterEach, beforeEach, expect, test } from 'vitest';
import { provisionAdmin } from '../../server/auth';
import { admin, fixture, member } from './fixture';

let api: Awaited<ReturnType<typeof fixture>>;
let adminToken: string;
let memberToken: string;

const sample = {
  code: 'STAGE-01',
  name: 'The Blue Hour',
  venue: 'Foundry Hall',
  category: 'Concert',
  startsAt: '2035-06-04T17:00:00.000Z',
  price: 19.50,
  availableSeats: 20,
};

beforeEach(async () => {
  api = await fixture();
  await provisionAdmin(api.db, admin);
  await api.request('/api/auth/register', 'POST', member);
  adminToken = await api.token(admin);
  memberToken = await api.token(member);
});
afterEach(async () => { await api.close(); });

const create = (overrides = {}) => api.request('/api/events', 'POST', { ...sample, ...overrides }, adminToken);
const list = () => api.request('/api/events', 'GET', undefined, memberToken);

test('only the featured hiring event is public and its seats reflect bookings', async () => {
  const path = '/api/featured-hiring';
  await create({ code: 'OTHER-HIRING', category: 'Hiring' });
  expect(await api.request(path)).toMatchObject({ status: 200, body: null });

  const hiring = await create({
    code: 'DEMO-HIRING-INCUBYTE', name: 'Incubyte Hiring', category: 'Hiring', price: 0, availableSeats: 10,
  });
  expect(await api.request(path)).toMatchObject({ status: 200, body: hiring.body });
  const booking = await api.request(`/api/events/${hiring.body.id}/book`, 'POST', { tickets: 1 }, memberToken);
  expect(booking.status).toBe(201);
  expect((await api.request(path)).body.availableSeats).toBe(9);

  const edit = await api.request(`/api/events/${hiring.body.id}`, 'PUT', { ...hiring.body, startsAt: '2035-06-01T12:00:00Z' }, adminToken);
  expect(edit.status).toBe(200);
  expect((await api.request(path)).body).toBeNull();
});

test('the public screening preview includes only upcoming demo cinema events', async () => {
  const cinema = { category: 'Cinema' };
  const later = await create({ ...cinema, code: 'DEMO-MOVIE-LATER', name: 'Later demo' });
  const earlier = await create({ ...cinema, code: 'DEMO-MOVIE-EARLY', name: 'Earlier demo', startsAt: '2035-06-03T18:00:00Z' });
  await create({ ...cinema, code: 'PRIVATE-CINEMA', name: 'Private cinema event' });
  await create({ code: 'DEMO-MOVIE-CONCERT', name: 'Different category' });
  await create({ ...cinema, code: 'DEMO-MOVIE-PAST', startsAt: '2035-06-01T12:00:00Z' });
  const removed = await create({ ...cinema, code: 'DEMO-MOVIE-DELETED' });
  await api.request(`/api/events/${removed.body.id}`, 'DELETE', undefined, adminToken);

  const featured = await api.request('/api/featured-screenings');
  expect(featured.status).toBe(200);
  expect(featured.body).toEqual([earlier.body, later.body]);
  expect((await api.request('/api/events')).status).toBe(401);
});

test('the listed and upcoming movie lineups stay separate', async () => {
  const listed = await create({ code: 'DEMO-MOVIE-LISTED', category: 'Cinema', name: 'Listed film' });
  const upcoming = await create({ code: 'DEMO-MOVIE-UPCOMING-PREVIEW', category: 'Cinema', name: 'Upcoming film' });
  await create({ code: 'DEMO-MOVIE-UPCOMING-NOW', category: 'Cinema', startsAt: '2035-06-01T12:00:00Z' });
  expect((await api.request('/api/featured-screenings')).body).toEqual([listed.body]);
  const next = await api.request('/api/featured-screenings?section=upcoming');
  expect(next.status).toBe(200);
  expect(next.body).toEqual([upcoming.body]);
});

test('admin creates an event with all required fields and members can list it', async () => {
  const created = await create();
  expect(created.status).toBe(201);
  expect(created.body).toMatchObject({ ...sample, id: expect.any(String) });
  const response = await list();
  expect(response.status).toBe(200);
  expect(response.body).toEqual([created.body]);
});

test('members cannot add, edit, delete or add seats to events', async () => {
  for (const [method, path, body] of [
    ['POST', '/api/events', sample],
    ['PUT', '/api/events/an-id', sample],
    ['DELETE', '/api/events/an-id', undefined],
    ['POST', '/api/events/an-id/add-seats', { seats: 2 }],
  ] as const) {
    expect((await api.request(path, method, body, memberToken)).status).toBe(403);
  }
});

test('a duplicate event code is rejected on create and update', async () => {
  const first = await create();
  const second = await create({ code: 'STAGE-02' });
  const duplicate = await create({ code: 'stage-01' });
  expect(duplicate.status).toBe(409);
  expect(duplicate.body.error).toMatch(/code/i);
  const edit = await api.request(`/api/events/${second.body?.id}`, 'PUT', sample, adminToken);
  expect(edit.status).toBe(409);
  const events = await list();
  expect(events.body).toEqual(expect.arrayContaining([first.body, second.body]));
});

test('admin can edit event details while keeping the current available seats', async () => {
  const { availableSeats, ...details } = sample;
  const { body: event } = await create();
  const response = await api.request(`/api/events/${event?.id}`, 'PUT', { ...details, name: 'Late Show', price: 27.25 }, adminToken);
  expect(response.status).toBe(200);
  expect(response.body).toMatchObject({ name: 'Late Show', price: 27.25, availableSeats });
});

test('admin can add whole seats, and invalid input leaves seats unchanged', async () => {
  const { body: event } = await create();
  const path = `/api/events/${event?.id}/add-seats`;
  expect((await api.request(path, 'POST', { seats: 3 }, adminToken)).body).toMatchObject({ availableSeats: 23 });
  expect((await api.request(path, 'POST', { seats: 1.5 }, adminToken)).status).toBe(400);
  expect((await list()).body).toEqual([expect.objectContaining({ availableSeats: 23 })]);
});

test('admin can delete an event from the event list and search', async () => {
  const { body: event } = await create();
  const path = `/api/events/${event?.id}`;
  expect((await api.request(path, 'DELETE', undefined, adminToken)).status).toBe(204);
  expect((await list()).body).toEqual([]);
  expect((await api.request('/api/events/search', 'GET', undefined, memberToken)).body).toEqual([]);
  expect((await api.request(path, 'DELETE', undefined, adminToken)).status).toBe(404);
});

test('upcoming events exclude past events and events starting exactly now', async () => {
  await create({ code: 'OLD', startsAt: '2035-06-01T11:59:59.999Z' });
  await create({ code: 'NOW', startsAt: '2035-06-01T12:00:00.000Z' });
  const future = await create();
  expect((await list()).body).toEqual([future.body]);
});

test('search filters name, venue, category, date range and price range together', async () => {
  const matching = await create();
  await create({ code: 'NAME', name: 'Night Shift' });
  await create({ code: 'VENUE', venue: 'Mountain Stage' });
  await create({ code: 'CATEGORY', category: 'Theatre' });
  await create({ code: 'DATE', startsAt: '2035-06-05T00:00:00.000Z' });
  await create({ code: 'PRICE', price: 20.01 });
  const query = 'name=BLUE&venue=foundry&category=concert&dateFrom=2035-06-04&dateTo=2035-06-04&minPrice=19.5&maxPrice=20';
  const response = await api.request(`/api/events/search?${query}`, 'GET', undefined, memberToken);
  expect(response.status).toBe(200);
  expect(response.body).toEqual([matching.body]);
});

test('invalid ranges and invalid event values return clear validation errors', async () => {
  for (const changes of [{ price: -1 }, { startsAt: 'not a date' }, { availableSeats: 1.5 }, { name: '  ' }]) {
    const response = await create(changes);
    expect(response.status).toBe(400);
    expect(response.body.error).toBeTruthy();
  }
  expect((await api.request('/api/events/search?minPrice=25&maxPrice=20', 'GET', undefined, memberToken)).status).toBe(400);
  expect((await api.request('/api/events/search?dateFrom=2035-06-05&dateTo=2035-06-04', 'GET', undefined, memberToken)).status).toBe(400);
});
