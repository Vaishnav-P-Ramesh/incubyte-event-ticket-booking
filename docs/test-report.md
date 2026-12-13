# Test report

The test suites and production build were rerun on December 13, 2026 on Windows with Node.js 24.21.0, Vitest 4.1.12 and Chromium through Playwright. The suites passed 32 API and database tests and 8 browser tests.

| Check | Command | Result |
| --- | --- | --- |
| Authentication API | `npm test` | 6 passed |
| Events API and public features | `npm test` | 12 passed |
| Bookings API and numbered seating | `npm test` | 13 passed |
| Database transaction isolation | `npm test` | 1 passed |
| Chromium workflows | `npm run test:e2e` | 8 passed |
| TypeScript and Vite production build | `npm run build` | Passed |
| Fresh-checkout setup | README install, admin provisioning and both local servers | Passed |
| Hosted preview and redeployment | Vercel and Turso integration smoke tests | Passed |

## Backend coverage

Coverage from `npm run test:coverage` includes the server entry points.

| Metric | Coverage |
| --- | ---: |
| Statements | 79.42% (274/345) |
| Branches | 64.70% (99/153) |
| Functions | 84.26% (75/89) |
| Lines | 80.13% (242/302) |

The API tests cover the credential and role checks, duplicate event codes, all search filter fields, validation errors, and the exact start-time boundary. Booking checks exercise two database connections competing for the last seat, recorded prices after an event edit, insufficient inventory, booking isolation, and cancellation restoring seats once. The transaction isolation test verifies that a failed transaction cannot roll back another request's write. Local coverage includes the hosted database adapter, API process launcher, and admin CLI entry point, which the local HTTP tests do not exercise.

The Chromium tests cover registration, sign-in, search, booking, cancellation, event creation, editing, adding seats, and deleting events. They verify that the mobile header focuses the sign-in form and that the sign-in and event screens fit a 390 px viewport without horizontal scrolling.

The screening checks verify that the landing page lists only upcoming demo cinema events. Chromium verifies that choosing a featured screening focuses sign-in, opens the matching event after authentication without reloading the document, and respects the reduced-motion setting.

The movie-lineup checks verify that listed and upcoming movies are separated, and that Upcoming movies appears below Listed movies on the landing page.

The hiring checks verify that only the featured upcoming event is public and that booking a seat changes the published availability. The table supports ten seats, rejects competing reservations for the same seat, and releases a cancelled seat. Chromium verifies the featured dashboard placement, mobile deep link, official wordmark, sample count, booked-seat styling and seat labels in booking history.

The theme checks cover the system default, saved overrides after a reload and sign-in, mobile layout, admin dialog surfaces, and selected cinema seats.

The District artwork check verifies that all eight event covers load, that the covers are distinct, and that the image controls move between artwork on the same card.

The desktop layout check verifies that the sign-in form appears beside the ticket artwork in the opening viewport.

The cinema checks verify numbered-seat conflicts, cancellation releasing seats, and quantity-only reservations counting against the same capacity. Chromium verifies that the selected seat labels appear in both booking review and My bookings, and that seat feedback follows the browser’s reduced-motion preference.

The fresh-checkout smoke test installed dependencies with `npm ci`, created the SQLite file with `npm run admin:create` and started both servers. It created an event through the frontend proxy, registered a member, booked two tickets and verified that cancellation returned both seats.

The Vercel preview check registered two members and had them compete for the last seat. One booking succeeded, one was rejected, and cancelling the successful booking restored one seat. Repeating cancellation left inventory unchanged. A new deployment recovered the account and cancelled booking, and a deliberately failed Turso write left no row behind.
