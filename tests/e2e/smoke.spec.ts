import { expect, test } from '@playwright/test';

test('critical CourtEdge routes render with synthetic loopback browser state', async ({ page }) => {
  const consoleErrors: string[] = [];
  const uncaught: string[] = [];
  const externalOrigins = new Set<string>();

  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => uncaught.push(error.message));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.hostname !== '127.0.0.1') {
      externalOrigins.add(url.origin);
    }
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?guest=1', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('body')).not.toBeEmpty();

  for (const path of ['/gametime', '/data', '/learn', '/profile']) {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
  }

  await page.goto('/data', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('link', { name: 'Start First Match' })).toBeVisible();
  await page.goto('/learn', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('link', { name: 'Start First Match' })).toBeVisible();
  await page.goto('/profile#founder-contact', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Love this app?' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Tournament QR/ })).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(uncaught).toEqual([]);
  expect([...externalOrigins]).toEqual([]);
});
