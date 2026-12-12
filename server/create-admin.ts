import 'dotenv/config';
import { provisionAdmin } from './auth.js';
import { openDatabase } from './config.js';
import { hostedDatabase } from './turso.js';

const db = process.argv.includes('--hosted') ? hostedDatabase() : openDatabase();
try {
  const user = await provisionAdmin(db, {
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  });
  console.log(`Admin account created for ${user.email}.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  db.close();
}
