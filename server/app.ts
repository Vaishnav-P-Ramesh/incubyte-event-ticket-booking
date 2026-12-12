import express from 'express';
import type { DatabaseSync } from 'node:sqlite';

export function createApp(_db: DatabaseSync, _secret: string, _now: () => number = Date.now) {
  const app = express();
  app.use(express.json());
  return app;
}
