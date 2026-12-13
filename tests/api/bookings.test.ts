import { afterEach, beforeEach, expect, test } from 'vitest';
import { provisionAdmin } from '../../server/auth';
import { admin, fixture, member, startApi } from './fixture';

let api: Awaited<ReturnType<typeof fixture>>;
let adminToken: string;
let memberToken: string;
let otherToken: string;

const other = { email: 'another@example.test', password: 'another-passphrase' };
const details = {
  code: 'HALL-01', name: 'Night at the Hall', venue: 'Civic Hall', category: 'Theatre',
  startsAt: '2035-06-03T17:00:00.000Z', price: 19.95,
};

beforeEach(async () => {
  api = await fixture();
  await provisionAdmin(api.db, admin);
  await api.request('/api/auth/register', 'POST', member);
  await api.request('/api/auth/register', 'POST', other);
  [adminToken, memberToken, otherToken] = await Promise.all([
    api.token(admin), api.token(member), api.token(other),
  ]);
});
afterEach(async () => { await api.close(); });

async function createEvent(availableSeats = 3, overrides = {}) {
  const response = await api.request('/api/events', 'POST', { ...details, availableSeats, ...overrides }, adminToken);
  expect(response.status).toBe(201);
  return response.body.id as string;
}

const book = (id: string, tickets: unknown, token = memberToken) =>
  api.request(`/api/events/${id}/book`, 'POST', { tickets }, token);
const cancel = (id: string, token = memberToken) =>
  api.request(`/api/bookings/${id}/cancel`, 'POST', undefined, token);
const myBookings = (token = memberToken) => api.request('/api/bookings/me', 'GET', undefined, token);
const events = () => api.request('/api/events', 'GET', undefined, memberToken);

test('numbered cinema seats are reserved once and released on cancellation', async () => {
  const id = await createEvent(3, { code: 'DEMO-MOVIE-SEATS', category: 'Cinema' });
  const path = `/api/events/${id}`;
  expect((await api.request(`${path}/seats`)).status).toBe(401);
  const before = await api.request(`${path}/seats`, 'GET', undefined, memberToken);
  expect(before.status).toBe(200);
  expect(before.body).toMatchObject({ capacity: 3, unavailable: [], price: 19.95 });

  const competing = await Promise.all([memberToken, otherToken].map(token =>
    api.request(`${path}/book`, 'POST', { tickets: 1, seatNumbers: [2] }, token),
  ));
  expect(competing.map(result => result.status).sort()).toEqual([201, 409]);
  const index = competing.findIndex(result => result.status === 201);
  const winning = competing[index].body;
  const owner = [memberToken, otherToken][index];
  expect(winning.seatNumbers).toEqual([2]);
  expect((await api.request(`${path}/seats`, 'GET', undefined, memberToken)).body.unavailable).toEqual([2]);
  expect((await cancel(winning.id, owner)).body.seatNumbers).toEqual([2]);
  expect((await api.request(`${path}/seats`, 'GET', undefined, memberToken)).body.unavailable).toEqual([]);
  expect((await myBookings(owner)).body).toEqual([expect.objectContaining({ status: 'cancelled', seatNumbers: [2] })]);
});

test('the ten hiring seats support named reservations, conflicts and cancellation', async () => {
  const id = await createEvent(10, { code: 'DEMO-HIRING-INCUBYTE', category: 'Hiring' });
  const path = `/api/events/${id}`;
  const plan = () => api.request(`${path}/seats`, 'GET', undefined, memberToken);
  expect(await plan()).toMatchObject({ status: 200, body: { capacity: 10, availableSeats: 10, unavailable: [] } });
  const reserve = (seat: number, token: string) => api.request(`${path}/book`, 'POST', { tickets: 1, seatNumbers: [seat] }, token);
  expect((await reserve(11, memberToken)).status).toBe(400);
  const competing = await Promise.all([memberToken, otherToken].map(token => reserve(10, token)));
  expect(competing.map(result => result.status).sort()).toEqual([201, 409]);
  const winner = competing.findIndex(result => result.status === 201);
  expect((await plan()).body).toMatchObject({ capacity: 10, availableSeats: 9, unavailable: [10] });
  expect((await cancel(competing[winner].body.id, [memberToken, otherToken][winner])).status).toBe(200);
  expect((await plan()).body).toMatchObject({ availableSeats: 10, unavailable: [] });
  expect((await api.request(`${path}/add-seats`, 'POST', { seats: 1 }, adminToken)).status).toBe(400);
});

test('numbered cinema bookings respect existing quantity reservations and reject invalid seat selections', async () => {
  const id = await createEvent(3, { code: 'DEMO-MOVIE-QUANTITY', category: 'Cinema' });
  expect((await book(id, 1)).status).toBe(201);
  const path = `/api/events/${id}`;
  expect((await api.request(`${path}/seats`, 'GET', undefined, otherToken)).body).toMatchObject({ capacity: 3, unavailable: [3] });
  for (const [tickets, seatNumbers, status] of [[2, [1, 1], 400], [1, [4], 400], [1, [3], 409]] as const) {
    expect((await api.request(`${path}/book`, 'POST', { tickets, seatNumbers }, otherToken)).status).toBe(status);
  }
  expect((await events()).body).toEqual([expect.objectContaining({ availableSeats: 2 })]);
});

test('booking stores the owner, event, quantity, price snapshot, time and confirmed status', async () => {
  const eventId = await createEvent();
  const result = await book(eventId, 2);
  expect(result.status).toBe(201);
  expect(result.body).toMatchObject({
    id: expect.any(String), userId: expect.any(String), eventId, tickets: 2,
    totalPrice: 39.90, bookedAt: '2035-06-01T12:00:00.000Z', status: 'confirmed',
    event: { id: eventId, name: details.name },
  });
  expect((await events()).body).toEqual([expect.objectContaining({ availableSeats: 1 })]);
  await api.request(`/api/events/${eventId}`, 'PUT', { ...details, price: 30 }, adminToken);
  const response = await myBookings();
  expect(response.body).toEqual([expect.objectContaining({ id: result.body.id, totalPrice: 39.90 })]);
  expect((await myBookings(otherToken)).body).toEqual([]);
});

test('invalid and excessive ticket counts leave seats and booking history unchanged', async () => {
  const id = await createEvent();
  for (const tickets of [0, -1, 1.5, '2', null]) {
    const result = await book(id, tickets);
    expect(result.status).toBe(400);
    expect(result.body.error).toMatch(/tickets/i);
  }
  const result = await book(id, 4);
  expect(result.status).toBe(409);
  expect(result.body.error).toMatch(/seats/i);
  expect((await events()).body).toEqual([expect.objectContaining({ availableSeats: 3 })]);
  expect((await myBookings()).body).toEqual([]);
});

test('booking is closed at the exact start time', async () => {
  const id = await createEvent(3, { startsAt: '2035-06-01T12:00:00.000Z' });
  const result = await book(id, 1);
  expect(result.status).toBe(409);
  expect((await myBookings()).body).toEqual([]);
});

test('an unauthenticated request cannot book, list or cancel bookings', async () => {
  for (const [path, method, data] of [
    ['/api/events/missing/book', 'POST', { tickets: 1 }],
    ['/api/bookings/me', 'GET', undefined],
    ['/api/bookings/missing/cancel', 'POST', undefined],
  ] as const) {
    expect((await api.request(path, method, data)).status).toBe(401);
  }
});

test('two API connections competing for the final seat can confirm only one booking', async () => {
  const id = await createEvent(1);
  const secondConnection = await startApi(api.databasePath);
  try {
    const responses = await Promise.all([
      book(id, 1),
      secondConnection.request(`/api/events/${id}/book`, 'POST', { tickets: 1 }, otherToken),
    ]);
    expect(responses.map(result => result.status).sort()).toEqual([201, 409]);
    const firstHistory = await myBookings();
    const secondHistory = await myBookings(otherToken);
    expect(firstHistory.body.length + secondHistory.body.length).toBe(1);
    expect((await events()).body).toEqual([expect.objectContaining({ availableSeats: 0 })]);
  } finally {
    await secondConnection.close();
  }
});

test('only the owner can cancel and the seats return exactly once', async () => {
  const id = await createEvent();
  const { body: booking } = await book(id, 2);
  expect((await cancel(booking?.id, otherToken)).status).toBe(403);
  expect((await cancel(booking?.id, adminToken)).status).toBe(403);
  expect((await events()).body).toEqual([expect.objectContaining({ availableSeats: 1 })]);
  const cancelled = await cancel(booking?.id);
  expect(cancelled.status).toBe(200);
  expect(cancelled.body.status).toBe('cancelled');
  expect((await cancel(booking?.id)).status).toBe(409);
  expect((await myBookings()).body).toEqual([expect.objectContaining({ status: 'cancelled' })]);
  expect((await events()).body).toEqual([expect.objectContaining({ availableSeats: 3 })]);
});

test('cancellation is closed when the event starts', async () => {
  const id = await createEvent();
  const { body: booking } = await book(id, 1);
  const later = await startApi(api.databasePath, () => Date.parse(details.startsAt));
  try {
    const response = await later.request(`/api/bookings/${booking?.id}/cancel`, 'POST', undefined, memberToken);
    expect(response.status).toBe(409);
    expect((await myBookings()).body).toEqual([expect.objectContaining({ status: 'confirmed' })]);
    expect((await events()).body).toEqual([expect.objectContaining({ availableSeats: 2 })]);
  } finally {
    await later.close();
  }
});

test('deleting an event closes sales and preserves booking history and cancellation', async () => {
  const id = await createEvent();
  const { body: booking } = await book(id, 1);
  expect((await api.request(`/api/events/${id}`, 'DELETE', undefined, adminToken)).status).toBe(204);
  expect((await book(id, 1)).status).toBe(404);
  expect((await myBookings()).body).toEqual([expect.objectContaining({
    eventId: id, event: expect.objectContaining({ name: details.name, deleted: true }),
  })]);
  expect((await cancel(booking?.id)).status).toBe(200);
});

test('adding seats accounts for confirmed tickets that may be returned later', async () => {
  const id = await createEvent(Number.MAX_SAFE_INTEGER);
  const { body: booking } = await book(id, 1);
  const response = await api.request(`/api/events/${id}/add-seats`, 'POST', { seats: 1 }, adminToken);
  expect(response.status).toBe(400);
  expect((await cancel(booking?.id)).status).toBe(200);
  expect((await events()).body).toEqual([expect.objectContaining({ availableSeats: Number.MAX_SAFE_INTEGER })]);
});

test('a booking total outside the supported range leaves seats intact', async () => {
  const id = await createEvent(3, { price: 50_000_000_000_000 });
  const response = await book(id, 2);
  expect(response.status).toBe(400);
  expect((await events()).body).toEqual([expect.objectContaining({ availableSeats: 3 })]);
  expect((await myBookings()).body).toEqual([]);
});
