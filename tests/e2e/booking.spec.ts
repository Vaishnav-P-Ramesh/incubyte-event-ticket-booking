import { expect, test, type Page } from '@playwright/test';

const admin = { email: 'admin@example.test', password: 'admin-test-passphrase' };
const startsAt = '2090-06-15T18:30';

async function signIn(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible();
}

async function eventForm(page: Page, name: string, code: string) {
  await page.getByRole('button', { name: 'Add event' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Event name').fill(name);
  await form.getByLabel('Event code').fill(code);
  await form.getByLabel('Venue').fill('Civic Hall');
  await form.getByLabel('Category').fill('Concert');
  await form.getByLabel('Date and time').fill(startsAt);
  await form.getByLabel('Ticket price').fill('150.50');
  await form.getByLabel('Available seats').fill('2');
  await form.getByRole('button', { name: 'Create event' }).click();
  await expect(form).toBeHidden();
}

test('an admin creates an event and a member searches, books and cancels tickets', async ({ page }) => {
  await page.goto('/');
  await signIn(page, admin.email, admin.password);
  await eventForm(page, 'Midnight Strings', 'STRINGS');
  await page.getByRole('button', { name: 'Sign out' }).click();

  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Email').fill('visitor@example.test');
  await page.getByLabel('Password').fill('visitor-test-password');
  await page.getByRole('button', { name: 'Register', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Account created');
  await signIn(page, 'visitor@example.test', 'visitor-test-password');

  await page.getByLabel('Event name').fill('strings');
  await page.getByRole('button', { name: 'Search events' }).click();
  await expect(page.getByRole('heading', { name: 'Midnight Strings' })).toBeVisible();
  await page.getByRole('button', { name: 'Book Midnight Strings' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Tickets').fill('2');
  await dialog.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(page.getByRole('button', { name: 'Sold out' })).toBeDisabled();

  await page.getByRole('link', { name: 'My bookings' }).click();
  await expect(page.getByRole('heading', { name: 'My bookings' })).toBeVisible();
  await expect(page.getByText('Confirmed', { exact: true })).toBeVisible();
  await expect(page.getByText('₹301.00', { exact: true })).toBeVisible();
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
