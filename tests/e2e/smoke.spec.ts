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

  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.locator('body')).not.toBeEmpty();

  for (const path of ['/gametime', '/data', '/profile']) {
    await page.goto(path, { waitUntil: 'networkidle' });
    await expect(page.locator('main')).toBeVisible();
  }

  expect(consoleErrors).toEqual([]);
  expect(uncaught).toEqual([]);
  expect([...externalOrigins]).toEqual([]);
});
