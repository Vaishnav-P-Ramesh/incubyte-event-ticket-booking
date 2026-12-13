import { expect, test, type Page } from '@playwright/test';
import { localDateTime } from '../../src/api';
import { districtEvents } from '../../shared/district-events';

const admin = { email: 'admin@example.test', password: 'admin-test-passphrase' };
const startsAt = localDateTime(new Date(Date.now() + 7 * 24 * 60 * 60 * 1_000).toISOString());
const capture = process.env.EVENTLINE_SCREENSHOTS === '1';

test('desktop shows the sign-in form beside the ticket artwork', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const hero = page.locator('.auth-layout');
  const email = hero.getByLabel('Email', { exact: true });
  await expect(email).toBeInViewport({ timeout: 3500 });
  const formPosition = await email.boundingBox();
  const artworkPosition = await hero.locator('.ticket-illustration').boundingBox();
  expect(formPosition!.x + formPosition!.width).toBeLessThan(artworkPosition!.x);
});

test('featured screenings lead to the matching booking view on the same page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const film = 'The Final Piece';
  const login = await page.request.post('/api/auth/login', { data: admin });
  expect(login.ok()).toBeTruthy();
  const { token } = await login.json();
  const event = await page.request.post('/api/events', {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      code: 'DEMO-MOVIE-FINAL-PIECE', name: film, venue: 'Eventline Demo Cinema', category: 'Cinema',
      startsAt: new Date(Date.now() + 6 * 24 * 60 * 60 * 1_000).toISOString(), price: 190, availableSeats: 12,
    },
  });
  expect(event.status()).toBe(201);
  const upcomingFilm = 'Upcoming cinema fixture';
  const future = await page.request.post('/api/events', {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      code: 'DEMO-MOVIE-UPCOMING-FIXTURE', name: upcomingFilm, venue: 'Eventline Demo Cinema', category: 'Cinema',
      startsAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1_000).toISOString(), price: 210, availableSeats: 12,
    },
  });
  expect(future.status()).toBe(201);

  await page.goto('/');
  const navigationStart = await page.evaluate(() => performance.timeOrigin);
  const featured = page.getByRole('region', { name: 'Listed movies' });
  await page.getByRole('link', { name: 'Browse screenings', exact: true }).click();
  await expect(featured.getByRole('heading', { name: film })).toBeVisible();
  const upcoming = page.getByRole('region', { name: 'Upcoming movies' });
  await expect(upcoming.getByRole('heading', { name: upcomingFilm })).toBeVisible();
  await expect(featured.getByRole('heading', { name: upcomingFilm })).toHaveCount(0);
  await expect(upcoming.getByRole('heading', { name: film })).toHaveCount(0);
  const listedPosition = await featured.boundingBox();
  const upcomingPosition = await upcoming.boundingBox();
  expect(upcomingPosition!.y).toBeGreaterThan(listedPosition!.y);
  const poster = featured.getByRole('img', { name: `${film} poster` });
  await expect(poster).toBeVisible({ timeout: 3500 });
  await poster.scrollIntoViewIfNeeded();
  await expect.poll(() => poster.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(featured.getByRole('article').first()).toHaveCSS('animation-name', 'none');
  await featured.getByRole('button', { name: `Sign in to book ${film}` }).click();
  await expect(page.getByLabel('Email')).toBeFocused();
  await page.getByLabel('Email').fill(admin.email);
  await page.getByLabel('Password').fill(admin.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Search results' })).toBeVisible();
  await page.getByRole('button', { name: /^Filters/ }).click();
  await expect(page.getByLabel('Event name')).toHaveValue(film);
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: film }) });
  await expect(card.getByRole('img', { name: `${film} poster` })).toBeVisible();
  await expect(card.getByText('Cinema', { exact: true })).toBeVisible();
  await expect(card.getByText('Demo screening', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: `Book ${film}` }).click();
  const cinema = page.getByRole('dialog');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const firstSeat = cinema.getByRole('button', { name: 'Seat A2' });
  await firstSeat.click();
  await expect(firstSeat).toHaveCSS('animation-name', 'seat-confirm');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const secondSeat = cinema.getByRole('button', { name: 'Seat A3' });
  await secondSeat.click();
  await expect(secondSeat).toHaveAttribute('aria-pressed', 'true');
  await expect(secondSeat).toHaveCSS('animation-name', 'none');
  if (capture) await cinema.screenshot({ path: 'docs/screenshots/cinema-seats.png', animations: 'disabled' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(cinema).toHaveCSS('background-color', 'rgb(27, 29, 42)');
  await expect(secondSeat).toHaveCSS('background-color', 'rgb(165, 173, 255)');
  await expect(secondSeat).toHaveCSS('color', 'rgb(23, 26, 69)');
  await cinema.getByRole('button', { name: 'Review booking' }).click();
  await expect(cinema.getByText('A2, A3', { exact: true })).toBeVisible();
  await cinema.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(cinema).toBeHidden();
  await page.getByRole('link', { name: 'My bookings' }).click();
  await expect(page.getByText('Seats A2, A3')).toBeVisible();
  await page.getByRole('link', { name: 'Events', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Listed events' }).getByRole('heading', { name: film })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Upcoming movies' }).getByRole('heading', { name: upcomingFilm })).toBeVisible();
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(navigationStart);
});

test('the Incubyte feature shows sample registrations and leads to booking', async ({ page }) => {
  const login = await page.request.post('/api/auth/login', { data: admin });
  expect(login.ok()).toBeTruthy();
  const { token } = await login.json();
  const created = await page.request.post('/api/events', {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      code: 'DEMO-HIRING-INCUBYTE', name: 'Incubyte Hiring', venue: 'Online', category: 'Hiring',
      startsAt: new Date(Date.now() + 7 * 86_400_000).toISOString(), price: 0, availableSeats: 10,
    },
  });
  expect(created.status()).toBe(201);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#hiring');
  const feature = page.getByRole('region', { name: 'Incubyte Hiring' });
  await expect(feature.getByRole('heading', { name: 'Incubyte Hiring' })).toBeInViewport();
  await expect(feature.getByText('2,000', { exact: true })).toBeVisible();
  await expect(feature.getByText('10', { exact: true })).toBeVisible();
  await expect(feature.getByText('Sample registrations', { exact: true })).toBeVisible();
  const logo = feature.getByRole('img', { name: 'Incubyte logo' });
  await expect.poll(() => logo.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  if (capture) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await feature.screenshot({ path: 'docs/screenshots/incubyte-hiring.png', animations: 'disabled' });
  }
  await feature.getByRole('button', { name: 'Sign in to register' }).click();
  await expect(page.getByLabel('Email')).toBeFocused();
  await page.getByLabel('Email').fill(admin.email);
  await page.getByLabel('Password').fill(admin.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('button', { name: /^Filters/ }).click();
  await expect(page.getByLabel('Event name')).toHaveValue('Incubyte Hiring');
  await page.getByRole('link', { name: 'Events', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Events', exact: true })).toBeVisible();
  await expect(feature).toBeVisible();
  expect(await feature.evaluate(card => Boolean(card.compareDocumentPosition(document.querySelector('.filters')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBeTruthy();
  await feature.getByRole('button', { name: 'Book Incubyte Hiring' }).click();
  const dialog = page.getByRole('dialog');
  const table = dialog.getByRole('group', { name: 'Hiring seat map' });
  await expect(table.getByRole('button')).toHaveCount(10);
  const seat = table.getByRole('button', { name: 'Seat B5', exact: true });
  await seat.click();
  await expect(seat).toHaveCSS('background-color', 'rgb(244, 217, 156)');
  await dialog.getByRole('button', { name: 'Review booking' }).click();
  await expect(dialog.getByText('B5', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Confirm booking' }).click();
  const booked = table.getByRole('button', { name: 'Seat B5, booked' });
  await expect(booked).toBeDisabled();
  await expect(booked).toHaveCSS('background-color', 'rgb(156, 38, 55)');
  await expect(booked).toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(booked).toHaveCSS('animation-name', 'hiring-seat-booked');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(feature.getByText('9', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'My bookings' }).click();
  await expect(page.getByText('Seats B5', { exact: true })).toBeVisible();
});

test('the signed-out header takes mobile users straight to the sign-in form', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const shell = page.locator('.landing-shell');
  await expect(shell).toHaveCSS('animation-name', 'ticks-drift');
  const displacement = await shell.evaluate(element => {
    const drift = element.getAnimations()[0];
    drift.pause();
    drift.currentTime = 0;
    const start = getComputedStyle(element).backgroundPositionY;
    drift.currentTime = 2500;
    return [start, getComputedStyle(element).backgroundPositionY];
  });
  expect(displacement).toEqual(['0px, 0px', '20px, 20px']);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(shell).toHaveCSS('animation-name', 'none');
  if (capture) await page.screenshot({ path: 'docs/screenshots/mobile-sign-in.png', fullPage: true, animations: 'disabled' });
  await page.getByRole('banner').getByRole('link', { name: 'Sign in' }).click({ timeout: 3500 });
  await expect(page.getByLabel('Email')).toBeFocused();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('dark mode follows the system and saves an override across sign-in and reload', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 820 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Dark mode' });
  const root = page.locator('html');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(root).toHaveCSS('background-color', 'rgb(17, 18, 27)');
  await expect(page.getByLabel('Email')).toHaveCSS('background-color', 'rgb(27, 29, 42)');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await toggle.click();
  await expect(root).toHaveCSS('color-scheme', 'light');
  await page.reload();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await signIn(page, admin.email, admin.password);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Add event' }).click();
  await expect(page.getByRole('dialog')).toHaveCSS('background-color', 'rgb(27, 29, 42)');
});

test('every District event shows its own cover and can show more images', async ({ page }) => {
  const login = await page.request.post('/api/auth/login', { data: admin });
  expect(login.ok()).toBeTruthy();
  const { token } = await login.json();
  for (const event of districtEvents) {
    const created = await page.request.post('/api/events', {
      headers: { Authorization: `Bearer ${token}` },
      data: { ...event, startsAt: new Date(Date.now() + 14 * 86_400_000).toISOString() },
    });
    expect(created.status()).toBe(201);
  }
  await page.goto('/');
  await signIn(page, admin.email, admin.password);
  const district = page.getByRole('region', { name: 'Live events and experiences' });
  const sources = new Set<string>();
  for (const event of districtEvents) {
    const card = district.getByRole('article').filter({ has: page.getByRole('heading', { name: event.name, exact: true }) });
    const cover = card.getByRole('img', { name: `${event.name} cover`, exact: true });
    await cover.scrollIntoViewIfNeeded();
    await expect.poll(() => cover.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    sources.add((await cover.getAttribute('src'))!);
  }
  expect(sources.size).toBe(districtEvents.length);

  const anime = district.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Anime India Bangalore', exact: true }) });
  await anime.getByRole('button', { name: 'Next image' }).click();
  const poster = anime.getByRole('img', { name: 'Anime India Bangalore poster' });
  await expect.poll(() => poster.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(poster).toHaveCSS('animation-name', 'gallery-image-in');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(poster).toHaveCSS('animation-name', 'none');
  await anime.getByRole('button', { name: 'Previous image' }).click();
  await expect(anime.getByRole('img', { name: 'Anime India Bangalore cover' })).toBeVisible();
});

async function signIn(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Events', exact: true })).toBeVisible();
}

async function eventForm(page: Page, name: string, code: string, category = 'Concert', venue = 'Civic Hall') {
  await page.getByRole('button', { name: 'Add event' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Event name').fill(name);
  await form.getByLabel('Event code').fill(code);
  await form.getByLabel('Venue').fill(venue);
  await form.getByLabel('Category').fill(category);
  await form.getByLabel('Date and time').fill(startsAt);
  await form.getByLabel('Ticket price').fill('150.50');
  await form.getByLabel('Available seats').fill('2');
  await form.getByRole('button', { name: 'Create event' }).click();
  await expect(form).toBeHidden();
}

test('an admin creates an event and a member searches, books and cancels tickets', async ({ page }) => {
  await page.goto('/');
  if (capture) await page.screenshot({ path: 'docs/screenshots/sign-in.png', fullPage: true, animations: 'disabled' });
  await signIn(page, admin.email, admin.password);
  await eventForm(page, 'Midnight Strings', 'STRINGS');
  if (capture) {
    await eventForm(page, 'Design in Practice', 'DESIGN', 'Conference', 'Studio 4');
    await eventForm(page, 'Sunday at the Stage', 'STAGE', 'Theatre', 'Foundry Hall');
  }
  await page.getByRole('button', { name: 'Sign out' }).click();

  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Email').fill('visitor@example.test');
  await page.getByLabel('Password').fill('visitor-test-password');
  await page.getByRole('button', { name: 'Register', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Account created');
  await signIn(page, 'visitor@example.test', 'visitor-test-password');

  if (capture) {
    await expect(page.getByRole('heading', { name: 'Sunday at the Stage' })).toBeVisible();
    await page.screenshot({ path: 'docs/screenshots/events.png', fullPage: true, animations: 'disabled' });
  }
  await page.setViewportSize({ width: 390, height: capture ? 1080 : 844 });
  await expect(page.getByRole('heading', { name: 'Midnight Strings' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  if (capture) await page.screenshot({ path: 'docs/screenshots/mobile-events.png', animations: 'disabled' });
  await page.setViewportSize({ width: 1280, height: 720 });

  const filters = page.getByRole('button', { name: /^Filters/ });
  await expect(filters).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByLabel('Event name')).toBeHidden();
  await filters.click();
  await expect(filters).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('form', { name: 'Find events' })).toHaveCSS('animation-name', 'filter-reveal');
  await page.getByLabel('Event name').fill('strings');
  await page.getByRole('button', { name: 'Search events' }).click();
  await expect(filters).toHaveAttribute('aria-expanded', 'false');
  await expect(filters).toHaveAccessibleName('Filters (1)');
  await expect(filters).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Midnight Strings' })).toBeVisible();
  await page.getByRole('button', { name: 'Book Midnight Strings' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Tickets').fill('2');
  await dialog.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(page.getByRole('button', { name: 'Sold out' })).toBeDisabled();
  await filters.click();
  await expect(page.getByLabel('Event name')).toHaveValue('strings');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(filters).toHaveAccessibleName('Filters');
  await expect(filters).toHaveAttribute('aria-expanded', 'false');

  await page.getByRole('link', { name: 'My bookings' }).click();
  await expect(page.getByRole('heading', { name: 'My bookings' })).toBeVisible();
  await expect(page.getByText('Confirmed', { exact: true })).toBeVisible();
  await expect(page.getByText('₹301.00', { exact: true })).toBeVisible();
  if (capture) await page.screenshot({ path: 'docs/screenshots/bookings.png', fullPage: true, animations: 'disabled' });
  await page.getByRole('button', { name: 'Cancel booking' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel booking' }).click();
  await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Events', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Book Midnight Strings' })).toBeEnabled();
});

test('admin can edit an event, add seats and delete it', async ({ page }) => {
  await page.goto('/');
  await signIn(page, admin.email, admin.password);
  await eventForm(page, 'Original title', 'ORIGINAL');
  await page.getByRole('button', { name: 'Edit Original title' }).click();
  await page.getByRole('dialog').getByLabel('Event name').fill('Revised title');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { name: 'Revised title' })).toBeVisible();

  await page.getByRole('button', { name: 'Add seats to Revised title' }).click();
  await page.getByRole('dialog').getByLabel('Seats to add').fill('4');
  await page.getByRole('dialog').getByRole('button', { name: 'Add seats' }).click();
  await expect(page.getByRole('article').filter({ hasText: 'Revised title' })).toContainText('6 seats left');

  await page.getByRole('button', { name: 'Delete Revised title' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete event' }).click();
  await expect(page.getByRole('heading', { name: 'Revised title' })).toHaveCount(0);
});
