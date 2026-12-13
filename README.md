# Eventline

Eventline is a full-stack event ticket booking system built for the Incubyte TDD kata. Members register, sign in, search for events, book available tickets, and cancel eligible bookings. Admins create, edit, and delete events and add seats from the same dashboard.

[Open the live Vercel app](https://incubyte-event-ticket-booking-pi.vercel.app)

The public landing page shows listed movies first and movie previews below in Upcoming movies. Choosing a screening opens sign-in and carries the selection into the events dashboard within the same React page. Interface animations follow the browser’s reduced-motion preference.

## Run locally

You need Git and Node.js 24.16 or later. Node provides SQLite, so there is no separate database service to install.

```sh
git clone https://github.com/Vaishnav-P-Ramesh/incubyte-event-ticket-booking.git
cd incubyte-event-ticket-booking
npm ci
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Copy `.env.example` to `.env`. Use `Copy-Item .env.example .env` in PowerShell or `cp .env.example .env` in a POSIX shell. Paste the generated value into `JWT_SECRET`. By default the API uses port 3001 and stores its data in `data/event-ticket.sqlite`. Set `PORT` or `DATABASE_PATH` in `.env` if you need different values.

To create a local admin, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` and run the following command. Use a password of at least eight characters. Remove these two entries after provisioning. You can then sign in with that account and add an upcoming event. Public registration creates regular member accounts.

```sh
npm run admin:create
```

Start the API in one terminal and the frontend in a second terminal.

| Terminal | Command |
| --- | --- |
| Backend | `npm run dev:api` |
| Frontend | `npm run dev` |

Open [the local frontend](http://127.0.0.1:5173). The Vite development server sends API requests to the backend. The database starts empty. Admins can add events while signed in, including events with zero seats.

To build and preview the frontend, run `npm run build` and `npm exec -- vite preview --host 127.0.0.1`. Keep the backend running with `npm start` for the preview.

## Hosted setup

Vercel serves the React build and routes `/api/*` to the Express application. Production and Preview each use a separate Turso SQLite database through the Vercel Marketplace integration. Set `JWT_SECRET` separately in each Vercel environment. The normal local commands continue to use the on-disk SQLite file.

To provision a hosted admin, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in your local process environment and run the admin command against the intended Vercel environment.

```sh
vercel env run -e production -- node --import tsx server/create-admin.ts --hosted
```

## Screenshots

![Eventline landing page with the ticket illustration and featured screenings](docs/screenshots/sign-in.png)

![Incubyte Hiring feature showing registrations and available seats](docs/screenshots/incubyte-hiring.png)

![Events dashboard with Incubyte Hiring, the Filters button, and District event cards](docs/screenshots/events.png)

![Booking history with a confirmed ticket booking and cancellation action](docs/screenshots/bookings.png)

![Cinema seating plan with two seats selected before booking review](docs/screenshots/cinema-seats.png)

![Incubyte Hiring seating table in dark mode](docs/screenshots/hiring-seats.png)

[Mobile landing and sign-in](docs/screenshots/mobile-sign-in.png) · [Mobile events dashboard](docs/screenshots/mobile-events.png)

## API

Routes marked Signed in, Admin or Booking owner require the `Authorization: Bearer <token>` header returned by sign-in. Dates in API responses are ISO 8601 UTC timestamps. The UI formats dates in the browser’s time zone and shows prices in INR.

| Method and path | Access | Request |
| --- | --- | --- |
| `POST /api/auth/register` | Public | `email`, `password` |
| `POST /api/auth/login` | Public | `email`, `password` |
| `GET /api/featured-screenings` | Public | Up to six movies in the listed lineup. Use `?section=upcoming` for the upcoming lineup. |
| `GET /api/featured-hiring` | Public | The upcoming featured hiring event with its current seat count, or `null` |
| `GET /api/events` | Signed in | Upcoming events ordered by start time |
| `GET /api/events/search` | Signed in | `name`, `venue`, `category`, `dateFrom`, `dateTo`, `minPrice`, `maxPrice` |
| `POST /api/events` | Admin | `code`, `name`, `venue`, `category`, `startsAt`, `price`, `availableSeats` |
| `PUT /api/events/:id` | Admin | `code`, `name`, `venue`, `category`, `startsAt`, `price` |
| `DELETE /api/events/:id` | Admin | Removes the event from discovery |
| `POST /api/events/:id/add-seats` | Admin | `{ "seats": 50 }` |
| `GET /api/events/:id/seats` | Signed in | Numbered seat plan for a demo screening or the Incubyte hiring table |
| `POST /api/events/:id/book` | Signed in | `{ "tickets": 2 }`, or `{ "tickets": 2, "seatNumbers": [2, 3] }` for an event with numbered seats |
| `GET /api/bookings/me` | Signed in | The signed-in account’s booking history |
| `POST /api/bookings/:id/cancel` | Booking owner | Returns the tickets before the event starts |

Search combines the supplied filters. Name and venue accept partial matches, and category uses a case-insensitive match. Price and date ranges include their endpoints. Date-only API values refer to calendar days in UTC. Browser date filters use the local day and send UTC instants. Search can find past events, whose booking controls are disabled.

## Demo screenings

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD`, start the backend, then run `npm run seed:screenings`. Set `EVENTLINE_URL` to seed a hosted Eventline instance. Each screening has a stable code, so rerunning the command preserves existing events and inventory.

Film titles and posters come from [District’s movie listings](https://www.district.in/movies/). Eventline’s demo schedules, venues, prices and reservations are fictional.

Choose a screening, select numbered seats, review the total and confirm in the same page. Confirmed reservations store the selected seats in My bookings. Cancelling releases those seats, and earlier quantity-only bookings still count against capacity. Demo screenings above 200 seats use quantity-based booking.

## Demo hiring event

The [Incubyte Hiring feature](https://incubyte-event-ticket-booking-pi.vercel.app/#hiring) is an Eventline demo. It displays 2,000 sample registrations and starts with 10 bookable seats. The card uses the white wordmark from [Incubyte’s website](https://incubyte.co/).

To preview it locally, sign in as an admin and add an event named `Incubyte Hiring` with code `DEMO-HIRING-INCUBYTE`, category `Hiring`, venue `Online`, a future start date, price `0`, and `10` seats.

On the Events dashboard, **Book now** opens the illustrated table. Booked places are marked red and disabled, and the same labels appear in My bookings. Cancelling a booking releases its seats.

## District live events

Run `npm run seed:district` with the same admin settings as the screening seed to add the curated live catalogue. The script skips past dates and preserves existing bookings and seat counts. In the dashboard, each card links to its original District listing. Eventline bookings for those cards are demos.

The event cards display the cover art, posters and gallery photos from their linked District listings.

## Booking and inventory

SQLite enforces unique event codes. Codes are normalized to uppercase and stay reserved after an event is removed. Deletion closes sales and keeps the event details available to existing ticket holders through their history. An eligible existing booking can still be cancelled before its start time.

The API stores prices as integer minor units. Each booking stores its unit price and total at confirmation. Updating an event’s price leaves its existing booking totals intact. Booking and cancellation each use a SQLite write transaction to keep seats and records consistent. Event edits preserve inventory, which admins increase through the dedicated add-seats action.

## Tests and development history

```sh
npm test
npm run test:coverage
npx playwright install chromium
npm run test:e2e
npm run build
```

The API tests use real HTTP requests and temporary on-disk SQLite databases. The browser tests run against a temporary API and the React frontend. The [test report](docs/test-report.md) records the checks and coverage.

Git history records the failing tests before each core implementation. The date-filter refactor followed a green run and was verified against the same tests.

| Workflow | Red | Green |
| --- | --- | --- |
| Authentication and admin provisioning | [26a5722](https://github.com/Vaishnav-P-Ramesh/incubyte-event-ticket-booking/commit/26a5722) | [c1291f0](https://github.com/Vaishnav-P-Ramesh/incubyte-event-ticket-booking/commit/c1291f0) |
| Event management and search | [597cf9b](https://github.com/Vaishnav-P-Ramesh/incubyte-event-ticket-booking/commit/597cf9b) | [ce7d9c0](https://github.com/Vaishnav-P-Ramesh/incubyte-event-ticket-booking/commit/ce7d9c0) |
| Booking, inventory, and cancellation | [7156610](https://github.com/Vaishnav-P-Ramesh/incubyte-event-ticket-booking/commit/7156610) | [a9bae42](https://github.com/Vaishnav-P-Ramesh/incubyte-event-ticket-booking/commit/a9bae42) |
| Member and admin browser workflows | [002fdef](https://github.com/Vaishnav-P-Ramesh/incubyte-event-ticket-booking/commit/002fdef) | [5aa0698](https://github.com/Vaishnav-P-Ramesh/incubyte-event-ticket-booking/commit/5aa0698) |

[Date-filter refactor](https://github.com/Vaishnav-P-Ramesh/incubyte-event-ticket-booking/commit/3b2455e)

## My AI Usage

I used OpenAI Codex for implementation, tests, and verification. I supplied the assessment as the project specification and selected Express with TypeScript, file-backed SQLite, a local admin setup command, and a public repository. Codex implemented the REST API and React/Tailwind interface, wrote and ran the test-first slices, captured browser screenshots, and prepared the submission materials.

I used GPT-6.2 Astra through the Codex CLI as an engineering advisor. Astra advised on the build sequence, SQLite transaction boundaries and test cases, and the recovery from the Windows Git permissions problem. It also reviewed the result before publication. The executor made the changes and verified them.

For the optional live deployment, I used Codex to adapt the existing API for Vercel and to verify the hosted workflow. Astra advised on keeping the same SQLite schema and on testing concurrent bookings against the hosted database.

For the visual refresh, I supplied Tessel as a reference. Codex adapted its typography, grid lines and cobalt accents to Eventline and built an original ticket illustration in CSS.

I supplied District as the source for demo movie titles. Codex added the public screening preview, carried the selected title into the authenticated dashboard, and tested the single-page flow and reduced-motion behavior.

For later updates, I supplied the hiring-table reference and asked for dark mode, live-event artwork, collapsible filters and motion. Codex connected the hiring seat map to the existing reservation and cancellation transactions, added District images and source links, and used browser tests to confirm the new interactions.

AI sped up the work across the backend, frontend, and browser tests. The failing tests were important for checking that the resulting behavior came from the intended implementation. In particular, the two-connection final-seat test and the cancellation boundary tests turned the inventory advice into observable checks. The build and browser runs also caught issues in the test fixture and sign-in flow that needed corrections.

Commits made with AI assistance carry the OpenAI Codex co-author trailer. The chat records are in [prompts/](prompts/).
