import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../../server/app';
import { provisionAdmin } from '../../server/auth';
import { localDatabase } from '../../server/database';

const directory = mkdtempSync(join(tmpdir(), 'eventline-browser-'));
const db = localDatabase(new DatabaseSync(join(directory, 'test.sqlite')));
const app = await createApp(db, 'only-for-the-automated-browser-test-run');
await provisionAdmin(db, { email: 'admin@example.test', password: 'admin-test-passphrase' });
const server = app.listen(3311, '127.0.0.1', () => console.log('Test API listening'));

function close() {
  server.close(() => {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  });
}

process.once('SIGTERM', close);
process.once('SIGINT', close);
