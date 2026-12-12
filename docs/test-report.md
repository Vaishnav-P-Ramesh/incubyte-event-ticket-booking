# Test report

Verified on Windows with Node.js 24.21.0, Vitest 4.1.12 and Chromium through Playwright.

| Check | Command | Result |
| --- | --- | --- |
| Authentication API | `npm test` | 6 passed |
| Events API | `npm test` | 9 passed |
| Bookings API | `npm test` | 10 passed |
| Chromium workflows | `npm run test:e2e` | 2 passed |
| TypeScript and Vite production build | `npm run build` | Passed |
| Fresh-checkout setup | README install, admin provisioning and both local servers | Passed |

## Backend coverage

Coverage from `npm run test:coverage` includes the server entry points.

| Metric | Coverage |
| --- | ---: |
| Statements | 85.89% (201/234) |
| Branches | 64.04% (57/89) |
| Functions | 93.18% (41/44) |
| Lines | 85.78% (181/211) |

The API tests cover the credential and role checks, duplicate event codes, all search filter fields, validation errors, and the exact start-time boundary. Booking checks exercise two database connections competing for the last seat, recorded prices after an event edit, insufficient inventory, booking isolation, and cancellation restoring seats once. The integration tests start the application factory directly, so the API process launcher and admin CLI entry point are outside coverage.

The Chromium tests cover registration, sign-in, search, booking, cancellation, event creation, editing, adding seats, and deleting events. The tests also check that the event list fits a 390 px viewport without horizontal scrolling.

The fresh-checkout smoke test installed dependencies with `npm ci`, created the SQLite file with `npm run admin:create` and started both servers. It created an event through the frontend proxy, registered a member, booked two tickets and verified that cancellation returned both seats.
