import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { localDatabase } from './database.js';

export function openDatabase() {
  const path = resolve(process.env.DATABASE_PATH || 'data/event-ticket.sqlite');
  mkdirSync(dirname(path), { recursive: true });
  return localDatabase(new DatabaseSync(path));
}
