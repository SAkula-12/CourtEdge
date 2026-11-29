import { expect, test, type Page } from '@playwright/test';
import { randomBytes, randomUUID } from 'node:crypto';
import type { RemoteMatch } from '../../src/lib/account-cache/graph';

test('private GameTime saves encrypted rows, retries uploads and restores My Tennis on another device', async ({ page, browser, baseURL }) => {
  const accountId = randomUUID();
  const key = randomBytes(32).toString('base64url');
  const records = new Map<string, RemoteMatch>();
  const seen = new Set<string>();
  let firstResponse = true;
  async function transport(target: Page) {
    await target.route('**/api/account/court', route => route.fulfill({ json: { accountId, key } }));
    await target.route('**/api/account/sync*', async route => {
      const request = route.request();
      expect(request.headers()['x-courtedge-account']).toBe(accountId);
      if (request.method() === 'GET') {
        return route.fulfill({ json: { matches: [...records.values()], nextCursor: null } });
      }
      const { matchId, expectedRevision, operationId, snapshot } = request.postDataJSON();
      const revision = expectedRevision + 1;
      expect(snapshot.match.playerName).toBe('Player');
      expect(snapshot.match.opponentName).toBe('Opponent');
      expect(snapshot.points.every((point: object) => !('undo' in point))).toBe(true);
      if (!seen.has(operationId)) {
        expect(records.get(matchId)?.revision ?? 0).toBe(expectedRevision);
        seen.add(operationId);
        records.set(matchId, { matchId, revision, snapshot });
      }
      if (firstResponse) {
        firstResponse = false;
        return route.abort('failed');
      }
      return route.fulfill({ json: { revision } });
    });
  }
  await transport(page);
  await page.goto('/account/court');
  await page.getByRole('textbox', { name: 'Your name' }).fill('Private Alpha');
  await page.getByRole('textbox', { name: 'Opponent' }).fill('Private Beta');
  await page.getByRole('button', { name: 'Start match' }).click();
  await page.getByRole('button', { name: 'Private Alpha', exact: true }).click();
  await page.getByRole('button', { name: 'Ace', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Undo last point' })).toBeEnabled();
  await expect.poll(() => records.size).toBe(1);
  await page.getByRole('button', { name: 'Sync now' }).click();
  await expect(page.getByText('Cloud history is up to date.')).toBeVisible();
  expect([...records.values()][0].snapshot.points).toHaveLength(1);
  const protectedRow = await page.evaluate(async id => {
    const req = indexedDB.open('CourtEdgeAccount-' + id);
    return new Promise<boolean>((resolve, reject) => {
      req.onerror = reject;
      req.onsuccess = () => {
        const handle = req.result;
        const read = handle.transaction('matches').objectStore('matches').getAll();
        read.onerror = reject;
        read.onsuccess = () => { const [row] = read.result; handle.close(); resolve(!!row?.sealed && !('playerName' in row)); };
      };
    });
  }, accountId);
  expect(protectedRow).toBe(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Undo last point' })).toBeEnabled();
  await page.getByRole('navigation').getByRole('link', { name: 'My Tennis' }).click();
  await expect(page).toHaveURL(/\/account\/court\/history$/);
  await page.getByRole('tab', { name: 'History (1)' }).click();
  await expect(page.getByRole('tabpanel').getByText('Private A. vs Private B.')).toBeVisible();
  await page.goto('/data');
  await expect(page.getByRole('button', { name: 'Sync now' })).toHaveCount(0);
  await expect(page.getByText(/Private A\.|Private B\./)).toHaveCount(0);

  const second = await browser.newContext({ baseURL, colorScheme: 'light', viewport: { width: 390, height: 844 } });
  try {
    const remote = await second.newPage();
    await transport(remote);
    await remote.goto('/account/court/history');
    await remote.getByRole('tab', { name: 'History (1)' }).click();
    await remote.getByRole('tabpanel').getByRole('link', { name: 'Match details' }).click();
    await expect(remote.getByRole('region', { name: 'Match statistics' })).toBeVisible();
    await expect(remote.getByText(/Private Alpha/)).toHaveCount(0);
  } finally { await second.close(); }
});

test('sign-out locks other courts and retains encrypted pending changes only for their owner', async ({ page, context }) => {
  const owner = randomUUID();
  let accountId = owner;
  const keys = new Map([[owner, randomBytes(32).toString('base64url')]]);
  await context.route('**/api/account/court', route => route.fulfill({ json: { accountId, key: keys.get(accountId) } }));
  await context.route('**/api/account/sync*', route => route.request().method() === 'PUT'
    ? route.fulfill({ status: 503 }) : route.fulfill({ json: { matches: [], nextCursor: null } }));
  const receiptId = randomBytes(16).toString('hex');
  let acknowledged = false;
  await context.route('**/api/account/cleanup', route => {
    if (route.request().method() === 'POST') {
      acknowledged = route.request().headers()['x-courtedge-cleanup'] === receiptId;
      return route.fulfill({ json: { completed: acknowledged } });
    }
    return route.fulfill({ json: { accountId: owner, reason: 'signout', receiptId } });
  });
  await page.goto('/account/court');
  await page.getByRole('textbox', { name: 'Your name' }).fill('FixtureOne');
  await page.getByRole('textbox', { name: 'Opponent' }).fill('FixtureTwo');
  await page.getByRole('button', { name: 'Start match' }).click();
  await expect(page.getByRole('heading', { name: 'Live scoring' })).toBeVisible();
  const cleanup = await context.newPage();
  await cleanup.goto('/account/court/cleanup');
  await expect(cleanup.getByRole('status')).toContainText('Encrypted changes are saved');
  expect(acknowledged).toBe(true);
  await expect(page).toHaveURL(/\/account$/);
  accountId = randomUUID();
  keys.set(accountId, randomBytes(32).toString('base64url'));
  await cleanup.goto('/account/court');
  await expect(cleanup.getByRole('heading', { name: 'New match' })).toBeVisible();
  await expect(cleanup.getByText('FixtureOne')).toHaveCount(0);
  accountId = owner;
  await cleanup.reload();
  await expect(cleanup.getByRole('button', { name: 'FixtureOne', exact: true })).toBeVisible();
});
