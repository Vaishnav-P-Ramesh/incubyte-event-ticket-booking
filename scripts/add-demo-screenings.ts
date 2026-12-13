import 'dotenv/config';
import { cinemaCategory, demoScreeningCodePrefix, upcomingScreeningCodePrefix } from '../shared/screenings.js';
import { districtEvents } from '../shared/district-events.js';

const screenings = [
  { suffix: 'FINAL-PIECE', name: 'The Final Piece', days: 5, price: 180, availableSeats: 36 },
  { suffix: 'ABEER', name: 'Abeer', days: 9, price: 200, availableSeats: 42 },
  { suffix: 'ANGRY-BIRDS-3', name: 'The Angry Birds Movie 3', days: 13, price: 240, availableSeats: 58 },
  { suffix: 'MOONWALK', name: 'Moonwalk', days: 15, price: 190, availableSeats: 38 },
  { suffix: 'REALITY', name: 'Reality', days: 17, price: 220, availableSeats: 44 },
  { suffix: 'JUMANJI', name: 'Jumanji: Open World', days: 23, price: 260, availableSeats: 64 },
  { suffix: 'DUNE-PART-THREE', name: 'Dune: Part Three', days: 25, price: 280, availableSeats: 64, upcoming: true },
  { suffix: '606', name: '606', days: 27, price: 190, availableSeats: 40, upcoming: true },
  { suffix: 'NAVORIA', name: 'Navoria', days: 29, price: 180, availableSeats: 36, upcoming: true },
  { suffix: 'KING', name: 'King', days: 31, price: 260, availableSeats: 58, upcoming: true },
  { suffix: 'DADA', name: 'Dada', days: 33, price: 230, availableSeats: 42, upcoming: true },
  { suffix: 'ATHIMANOHARAM', name: 'Athimanoharam', days: 35, price: 210, availableSeats: 44, upcoming: true },
];

const base = new URL(process.env.EVENTLINE_URL || 'http://127.0.0.1:3001');
const localHttp = base.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
if (base.protocol !== 'https:' && !localHttp) throw new Error('Use HTTPS for a hosted Eventline URL.');
const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;
if (!email || !password) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD for your Eventline admin.');

async function post(path: string, body: unknown, token?: string) {
  const response = await fetch(new URL(path, base), {
    method: 'POST',
    redirect: 'error',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error(`Eventline returned HTTP ${response.status} for ${path} without a JSON response.`);
  }
  return { response, data: await response.json() };
}

const { response: login, data: session } = await post('/api/auth/login', { email, password });
if (!login.ok || session.user?.role !== 'admin' || !session.token) throw new Error('Could not sign in as an Eventline admin.');

const now = new Date();
const movieEvents = screenings.map((screening, index) => {
  const startsAt = new Date(now);
  startsAt.setUTCDate(now.getUTCDate() + screening.days);
  startsAt.setUTCHours(13 + index % 3, 30, 0, 0);
  return {
    code: (screening.upcoming ? upcomingScreeningCodePrefix : demoScreeningCodePrefix) + screening.suffix,
    name: screening.name,
    venue: `Eventline Demo Cinema, Studio ${1 + index % 3}`,
    category: cinemaCategory,
    startsAt: startsAt.toISOString(),
    price: screening.price,
    availableSeats: screening.availableSeats,
  };
});
const catalogue = process.argv.includes('--district')
  ? districtEvents.filter(event => Date.parse(event.startsAt) > now.getTime()).map(({ listing, ...event }) => event)
  : movieEvents;

for (const event of catalogue) {
  const { response, data } = await post('/api/events', event, session.token);
  if (response.status === 409) {
    console.log(`Already added: ${event.name}`);
    continue;
  }
  if (response.status !== 201) throw new Error(`Could not add "${event.name}": ${data.error ?? response.status}`);
  console.log(`Added: ${event.name}`);
}
