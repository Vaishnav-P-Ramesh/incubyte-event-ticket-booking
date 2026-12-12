import 'dotenv/config';
import { createApp } from './app.js';
import { openDatabase } from './config.js';

const secret = process.env.JWT_SECRET;
if (!secret || Buffer.byteLength(secret) < 32) {
  throw new Error('Set JWT_SECRET to a randomly generated secret of at least 32 bytes.');
}

const db = openDatabase();
const port = Number(process.env.PORT || 3001);
const app = await createApp(db, secret);
const server = app.listen(port, '127.0.0.1', () => {
  const address = server.address();
  if (address && typeof address !== 'string') {
    console.log(`API listening at http://127.0.0.1:${address.port}`);
  }
});
server.on('close', () => db.close());
