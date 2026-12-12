import { afterEach, beforeEach, expect, test } from 'vitest';
import jwt from 'jsonwebtoken';
import { admin, fixture, member, testSecret } from './fixture';

let api: Awaited<ReturnType<typeof fixture>>;
beforeEach(async () => { api = await fixture(); });
afterEach(async () => { await api.close(); });

test('registration persists a regular account even if an admin role is in the request', async () => {
  const response = await api.request('/api/auth/register', 'POST', { ...member, role: 'admin' });
  expect(response.status).toBe(201);
  expect(response.body.user).toMatchObject({ email: member.email, role: 'member' });
  const login = await api.request('/api/auth/login', 'POST', member);
  expect(login.status).toBe(200);
  expect(login.body.user.role).toBe('member');
  expect(jwt.verify(login.body.token, testSecret, { algorithms: ['HS256'] })).toMatchObject({
    sub: login.body.user.id,
  });
});

test('email is unique regardless of letter case', async () => {
  await api.request('/api/auth/register', 'POST', member);
  const duplicate = await api.request('/api/auth/register', 'POST', { ...member, email: member.email.toUpperCase() });
  expect(duplicate.status).toBe(409);
  expect(duplicate.body.error).toBeTruthy();
});

test('registration rejects invalid email and short passwords', async () => {
  for (const credentials of [{ ...member, email: 'missing-at' }, { ...member, password: 'a' }]) {
    expect((await api.request('/api/auth/register', 'POST', credentials)).status).toBe(400);
  }
});

test('login rejects the wrong password', async () => {
  await api.request('/api/auth/register', 'POST', member);
  expect((await api.request('/api/auth/login', 'POST', { ...member, password: 'wrong-password' })).status).toBe(401);
});

test('event access requires an active signed token', async () => {
  expect((await api.request('/api/events')).status).toBe(401);
  expect((await api.request('/api/events', 'GET', undefined, 'invalid-token')).status).toBe(401);
  await api.request('/api/auth/register', 'POST', member);
  const current = jwt.decode(await api.token(member)) as jwt.JwtPayload;
  const expiredToken = jwt.sign({ sub: current.sub }, testSecret, { expiresIn: -1 });
  expect((await api.request('/api/events', 'GET', undefined, expiredToken)).status).toBe(401);
});

test('local provisioning creates an admin without a public admin endpoint', async () => {
  const { provisionAdmin } = await import('../../server/auth');
  await provisionAdmin(api.db, admin);
  const login = await api.request('/api/auth/login', 'POST', admin);
  expect(login.status).toBe(200);
  expect(login.body.user.role).toBe('admin');
});
