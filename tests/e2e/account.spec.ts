import { expect, test } from '@playwright/test';

test('unconfigured account entry explains availability and keeps guest tennis accessible', async ({ page }) => {
  await page.goto('/profile');
  const setup = page.getByRole('dialog', { name: 'Set up your profile' });
  await expect(setup).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Open account' }).click();
  await expect(page.getByRole('heading', { name: 'CourtEdge account' })).toBeVisible();
  const availability = page.getByRole('region', { name: 'Account availability' });
  await expect(availability.getByText(/Account services are disabled/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Use an invitation' })).toHaveCount(0);
  await page.getByRole('link', { name: 'GameTime' }).click();
  await expect(page.getByRole('heading', { name: 'New match', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'My Tennis' }).click();
  await expect(page.getByRole('heading', { name: 'My Tennis', exact: true })).toBeVisible();
});

test('localhost account preview labels example data and supports responsive keyboard navigation', async ({ page }, testInfo) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/account/preview');
  await expect(page.getByText(/Example data only/)).toBeVisible();
  await expect(page.getByText('player@example.test')).toBeVisible();
  await expect(page.getByText('Example identity')).toBeVisible();
  await expect(page.getByText('Age category', { exact: true })).toHaveCount(0);
  const nav = page.getByRole('navigation', { name: 'Account settings' });
  const membership = nav.getByRole('link', { name: 'Membership & billing' });
  await membership.focus();
  await page.keyboard.press('Enter');
  await expect(membership).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('Membership unavailable')).toBeVisible();
  await expect(page.getByRole('button', { name: /checkout/i })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('account-light-375.png') });

  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const privacy = nav.getByRole('link', { name: 'Privacy & data' });
  await privacy.click();
  await expect(privacy).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('Account deletion is unavailable in this environment.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Email a download link' })).toHaveCount(0);
  for (const width of [375, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(nav).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.screenshot({ path: testInfo.outputPath('account-dark-1440.png') });
});
