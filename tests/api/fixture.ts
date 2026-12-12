import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { once } from 'node:events';
import { createApp } from '../../server/app';
import { localDatabase } from '../../server/database';

export const testSecret = 'a-fake-signing-secret-for-automated-tests-only';
export const currentTime = Date.parse('2035-06-01T12:00:00Z');
export const member = { email: 'member@example.test', password: 'member-passphrase' };
export const admin = { email: 'admin@example.test', password: 'admin-passphrase' };

export async function startApi(databasePath: string, now = () => currentTime) {
  const db = localDatabase(new DatabaseSync(databasePath));
  const app = await createApp(db, testSecret, now);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test API did not bind a port');
  const { port } = address;

  async function request(path: string, method = 'GET', body?: unknown, token?: string) {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return {
      status: response.status,
      body: response.headers.get('content-type')?.includes('application/json')
        ? await response.json()
        : null,
    };
  }

  return {
    db,
    request,
    async token(credentials: typeof member) {
      const result = await request('/api/auth/login', 'POST', credentials);
      if (result.status !== 200) throw new Error(`Test login returned ${result.status}`);
      return result.body.token as string;
    },
    async close() {
      await new Promise<void>((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
      });
      db.close();
    },
  };
}

export async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), 'event-ticket-test-'));
  const databasePath = join(directory, 'test.sqlite');
  const api = await startApi(databasePath);
  return {
    ...api,
    databasePath,
    async close() {
      await api.close();
      await rm(directory, { recursive: true, force: true });
    },
  };
}
