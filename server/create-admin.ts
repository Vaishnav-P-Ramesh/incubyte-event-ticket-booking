import 'dotenv/config';
import { provisionAdmin } from './auth';
import { openDatabase } from './config';

const db = openDatabase();
try {
  const user = provisionAdmin(db, {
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
