import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../server/app.js';
import { hostedDatabase } from '../server/turso.js';

export const config = { api: { bodyParser: false } };

let app: ReturnType<typeof createApp> | undefined;

async function start() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error('JWT_SECRET must be configured.');
  const db = hostedDatabase();
  try {
    return await createApp(db, secret);
  } catch (error) {
    db.close();
    throw error;
  }
}

export default async function handler(request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const route = url.searchParams.get('__eventline_route');
  if (url.pathname === '/api/dispatch' && route) {
    url.searchParams.delete('__eventline_route');
    request.url = `/api/${route}${url.search}`;
  }
  let ready;
  try {
    app ??= start();
    ready = await app;
  } catch (error) {
    app = undefined;
    console.error('Booking API initialization failed:', error);
    response.writeHead(503, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'The booking service is temporarily unavailable.' }));
    return;
  }
  ready(request, response);
}
