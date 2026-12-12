import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import type { DatabaseQuery } from './database.js';
import { Router, type RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { HttpError, validate } from './http.js';

type Role = 'member' | 'admin';
export type User = { id: string; email: string; role: Role };
type StoredUser = User & { passwordHash: string };

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const registration = z.object({ email, password: z.string().min(8).max(128) });
const login = z.object({ email, password: z.string().min(1).max(128) });

export function initializeAccounts(db: DatabaseQuery) {
  return db.script(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('member', 'admin'))
    ) STRICT;
  `);
}

async function createAccount(db: DatabaseQuery, input: unknown, role: Role): Promise<User> {
  const { email, password } = validate(registration, input);
  const salt = randomBytes(16).toString('hex');
  const passwordHash = `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
  const id = randomUUID();
  const changes = await db.run(`
    INSERT INTO users (id, email, password_hash, role) VALUES (?, ?, ?, ?)
    ON CONFLICT(email) DO NOTHING
  `, id, email, passwordHash, role);
  if (changes === 0) throw new HttpError(409, 'That email already has an account.');
  return { id, email, role };
}

export async function provisionAdmin(db: DatabaseQuery, input: unknown): Promise<User> {
  await initializeAccounts(db);
  return createAccount(db, input, 'admin');
}

export function authRouter(db: DatabaseQuery, secret: string) {
  const routes = Router();
  routes.post('/register', async (request, response) => {
    response.status(201).json({ user: await createAccount(db, request.body, 'member') });
  });
  routes.post('/login', async (request, response) => {
    const { email, password } = validate(login, request.body);
    const account = await db.first<StoredUser>(`
      SELECT id, email, role, password_hash AS passwordHash FROM users WHERE email = ?
    `, email);
    const [salt, encodedHash] = account?.passwordHash.split(':') ?? ['missing-user', '00'.repeat(64)];
    const matches = timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(encodedHash, 'hex'));
    if (!account || !matches) throw new HttpError(401, 'Invalid email or password.');
    const { id, role } = account;
    const token = jwt.sign({}, secret, { subject: id, expiresIn: '8h', algorithm: 'HS256' });
    response.json({ token, user: { id, email, role } });
  });
  return routes;
}

export function authenticated(db: DatabaseQuery, secret: string): RequestHandler {
  return async (request, response, next) => {
    const token = request.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (token) {
      let claims;
      try {
        claims = jwt.verify(token, secret, { algorithms: ['HS256'] });
      } catch {
        throw new HttpError(401, 'Your session is invalid or expired. Sign in again.');
      }
      if (typeof claims === 'object' && typeof claims.sub === 'string') {
        const user = await db.first<User>('SELECT id, email, role FROM users WHERE id = ?', claims.sub);
        if (user) {
          response.locals.user = user;
          next();
          return;
        }
      }
    }
    throw new HttpError(401, 'Please sign in to continue.');
  };
}

export const requireAdmin: RequestHandler = (_request, response, next) => {
  const user = response.locals.user as User;
  if (user.role !== 'admin') throw new HttpError(403, 'This action requires an admin account.');
  next();
};
