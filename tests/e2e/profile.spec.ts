import { expect, test, type Page } from '@playwright/test';

async function onboard(page: Page, age: number) {
  await page.goto('/profile');
  const wizard = page.getByRole('dialog', { name: 'Set up your profile' });
  await wizard.getByLabel('Name', { exact: true }).fill('Fixture Player');
  await wizard.getByLabel('Age', { exact: true }).fill(String(age));
  if (age < 18) {
    await expect(wizard.getByText(/Junior profiles stay in this browser/)).toBeVisible();
    await expect(wizard.getByRole('textbox', { name: 'City', exact: true })).toHaveCount(0);
  }
  const next = wizard.getByRole('button', { name: 'Continue' });
  await next.click();
  await wizard.getByRole('combobox', { name: 'Dominant hand', exact: true }).selectOption('LEFT');
  await wizard.getByRole('combobox', { name: 'Backhand', exact: true }).selectOption('TWO_HANDED');
  await next.click();
  await wizard.getByRole('combobox', { name: 'Primary goal', exact: true }).selectOption('__custom__');
  await wizard.getByLabel('Your primary goal').fill('Practice return placement');
  await next.click();
  await wizard.getByRole('button', { name: 'Save profile' }).click();
  await expect(wizard).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit profile' })).toBeVisible();
}

async function confirmDeletion(page: Page) {
  await page.getByRole('button', { name: 'Delete local data' }).click();
  await page.getByRole('dialog', { name: 'Delete local data?' }).getByRole('button', { name: 'Delete data' }).click();
}

function deletionAlert(page: Page) {
  return page.getByRole('region', { name: 'Privacy and data' }).getByRole('alert');
}

async function startFixtureMatch(page: Page, player: string) {
  await page.goto('/gametime');
  await page.getByRole('textbox', { name: 'Your name', exact: true }).fill(player);
  await page.getByRole('textbox', { name: 'Opponent', exact: true }).fill('Synthetic Opponent');
  await page.getByRole('button', { name: 'Start match' }).click();
}

test('junior onboarding persists redacted display and restricted privacy settings', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'SpeechRecognition', {
      value: class {
        abort() { /* Synthetic API with no audio capture. */ }
      },
    });
  });
  await page.goto('/profile');
  const setup = page.getByRole('dialog', { name: 'Set up your profile' });
  await expect(setup).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(setup).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Set up profile' })).toBeFocused();

  await onboard(page, 15);
  await page.reload();
  await expect(page.getByText('Fixture P.', { exact: true })).toBeVisible();
  await expect(page.getByText('Fixture Player', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Practice return placement', { exact: true })).toBeVisible();
  const details = page.getByRole('region', { name: 'Player details' });
  await expect(details.getByText('Left', { exact: true })).toBeVisible();
  await expect(details.getByText('Two-handed', { exact: true })).toBeVisible();
  await expect(details.getByText('City and country')).toHaveCount(0);
  const privacy = page.getByRole('region', { name: 'Privacy and data' });
  await expect(privacy.getByText('Junior or age unconfirmed')).toBeVisible();
  await expect(privacy.getByText('Disabled', { exact: true })).toBeVisible();
  await expect(privacy.getByText('Unavailable', { exact: true })).toHaveCount(2);

  await startFixtureMatch(page, 'Fixture');
  await page.getByRole('button', { name: 'Fixture', exact: true }).click();
  await page.getByText('Point note and flags', { exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Point note' })).toBeVisible();
  await expect(page.getByText('Voice dictation requires a profile with an adult age.')).toBeVisible();
  await expect(page.getByRole('button', { name: /voice dictation/i })).toHaveCount(0);
});

test('deletion confirms keyboard focus, removes a saved match and clears the profile in another tab', async ({ page, context }) => {
  await onboard(page, 25);
  await startFixtureMatch(page, 'DeletionFixture');
  const suspend = page.getByRole('button', { name: 'Suspend match', exact: true });
  await suspend.click();
  await page.getByRole('button', { name: /Suspend Match.*resume later/i }).click();
  await expect(page.getByRole('button', { name: /DeletionFixture vs Synthetic Opponent.*Resume/ })).toBeVisible();

  const second = await context.newPage();
  await second.goto('/profile');
  await expect(second.getByText('Fixture Player', { exact: true })).toBeVisible();
  const analytics = await context.newPage();
  await analytics.goto('/data');
  const history = analytics.getByRole('tab', { name: 'History (1)' });
  await history.click();
  await expect(analytics.getByRole('tabpanel').getByText(/DeletionFixture vs Synthetic/)).toBeVisible();
  await page.goto('/profile');
  const opener = page.getByRole('button', { name: 'Delete local data' });
  const dialog = page.getByRole('dialog', { name: 'Delete local data?' });
  await opener.click();
  await expect(dialog.getByText(/Close other CourtEdge tabs/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Delete data' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  await expect(second.getByText('Fixture Player', { exact: true })).toBeVisible();

  await confirmDeletion(page);
  await expect(page.getByText(/Profile and match data deleted from this browser on .+\./)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('courtedge-profile'))).toBeNull();
  await expect(second.getByRole('heading', { name: 'No profile on this device' })).toBeAttached();
  await expect(second.getByText('Fixture Player', { exact: true })).toHaveCount(0);
  await expect(analytics.getByRole('tab', { name: 'History (1)' })).toHaveCount(0);
  await page.goto('/data');
  await expect(page.getByRole('heading', { name: 'No matches recorded yet' })).toBeVisible();
  await page.goto('/gametime');
  await expect(page.getByRole('heading', { name: 'New match' })).toBeVisible();
});

test('failed browser storage removal reports partial deletion and permits retry', async ({ page }) => {
  await onboard(page, 25);
  await page.evaluate(() => {
    const removeItem = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (key: string) {
      if (key === 'courtedge-profile') {
        Storage.prototype.removeItem = removeItem;
        throw new DOMException('Synthetic storage failure', 'SecurityError');
      }
      return removeItem.call(this, key);
    };
  });
  await confirmDeletion(page);
  await expect(deletionAlert(page)).toHaveText(/Local deletion could not be confirmed for all records/);
  await expect(page.getByText('Profile and match data deleted from this browser.')).toHaveCount(0);
  await confirmDeletion(page);
  await expect(page.getByText(/Profile and match data deleted from this browser on .+\./)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('courtedge-profile'))).toBeNull();
  await expect(deletionAlert(page)).toHaveCount(0);
});

for (const failure of ['delete', 'restart'] as const) {
  test(`database ${failure} failure reports the corresponding deletion outcome`, async ({ page }) => {
    await onboard(page, 25);
    await page.evaluate((phase) => {
      const deleteDatabase = IDBFactory.prototype.deleteDatabase;
      IDBFactory.prototype.deleteDatabase = function (name: string) {
        if (name !== 'CourtEdgeDB') return deleteDatabase.call(this, name);
        IDBFactory.prototype.deleteDatabase = deleteDatabase;
        if (phase === 'delete') throw new DOMException('Synthetic deletion failure', 'UnknownError');

        const request = deleteDatabase.call(this, name);
        request.addEventListener('success', () => {
          const open = IDBFactory.prototype.open;
          IDBFactory.prototype.open = function (database: string, version?: number) {
            if (database === name) {
              IDBFactory.prototype.open = open;
              throw new DOMException('Synthetic restart failure', 'SecurityError');
            }
            return version === undefined ? open.call(this, database) : open.call(this, database, version);
          };
        }, { once: true });
        return request;
      };
    }, failure);

    await confirmDeletion(page);
    await expect(deletionAlert(page)).toHaveText(failure === 'delete'
      ? /Local deletion could not be confirmed for all records/
      : /Local records were deleted, but match storage could not restart/);
    await expect(page.getByText('Profile and match data deleted from this browser.')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('courtedge-profile'))).toBeNull();
  });
}

test.describe('mobile navigation', () => {
  test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, colorScheme: 'dark' });

  test('bottom navigation fits the viewport and theme choice survives navigation and reload', async ({ page }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Primary' });
    await expect(nav).toHaveCSS('position', 'fixed');
    await expect(nav.getByRole('link')).toHaveCount(5);
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await nav.getByRole('link', { name: 'My Tennis' }).click();
    await expect(nav.getByRole('link', { name: 'My Tennis' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: 'My Tennis', exact: true })).toBeVisible();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.getByRole('button', { name: 'Switch to dark theme' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});

test('unauthenticated collaboration and guardian approval remain unavailable', async ({ page, request }) => {
  const disabledRoutes = [
    ['/claim-match', 'Claim match', /Match transfers .* unavailable/],
    ['/live-view/synthetic', 'Live spectator view', /Live match links are unavailable/],
    ['/live-score/synthetic', 'Live co-scoring', /Live match links are unavailable/],
    ['/dashboard/match/synthetic', 'Match dashboard', /Live match data is unavailable/],
    ['/parent-approval', 'Parent or guardian approval', /Verified approval is unavailable/],
  ] as const;
  for (const [path, title, message] of disabledRoutes) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    const availability = page.getByRole('region', { name: 'Availability' });
    await expect(availability.getByText(message)).toBeVisible();
    await expect(page.getByRole('main').getByRole('button')).toHaveCount(0);
  }
  const response = await request.post('/api/share/teaser');
  expect(response.status()).toBe(503);
  expect(await response.json()).toEqual({ error: 'Email delivery is unavailable.' });
});
