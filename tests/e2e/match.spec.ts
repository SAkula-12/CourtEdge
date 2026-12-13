import { expect, test, type Page } from '@playwright/test';

const player = 'Avery';
const opponent = 'Riley';

async function configureMatch(page: Page) {
  await page.getByRole('textbox', { name: 'Your name' }).fill(player);
  await page.getByRole('textbox', { name: 'Opponent' }).fill(opponent);
  await page.getByLabel('Surface').selectOption('CLAY');
  await page.getByRole('button', { name: 'Advanced scoring rules' }).click();
  await page.getByLabel('Deuce scoring').selectOption('no-ad');
}

function scoreRow(page: Page, name: string) {
  return page.getByRole('table', { name: 'Current match score' })
    .getByRole('row').filter({ has: page.getByRole('rowheader', { name: new RegExp(`^${name}`) }) });
}

async function recordPoint(page: Page, winner: string, classification: string) {
  await page.getByRole('button', { name: winner, exact: true }).click();
  await page.getByRole('button', { name: classification, exact: true }).click();
}

test('validates setup and recovers the suspended score and undo after reload', async ({ page }) => {
  await page.goto('/gametime');
  const start = page.getByRole('button', { name: 'Start match' });
  await start.click();
  await expect(page.getByRole('alert').getByText('Enter your name.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Your name' })).toBeFocused();

  await configureMatch(page);
  await page.getByRole('radio', { name: opponent }).check();
  await start.click();
  const undo = page.getByRole('button', { name: 'Undo last point', exact: true });
  await expect(undo).toBeDisabled();
  await expect(scoreRow(page, opponent).getByRole('rowheader')).toContainText('Serving');
  await recordPoint(page, opponent, 'Ace');
  await recordPoint(page, player, 'Forced Error');
  await expect(scoreRow(page, player).getByRole('cell')).toHaveText(['0', '0', '15']);
  await expect(scoreRow(page, opponent).getByRole('cell')).toHaveText(['0', '0', '15']);

  await page.getByRole('button', { name: 'Suspend match', exact: true }).click();
  await page.getByRole('button', { name: /Suspend Match.*resume later/i }).click();
  const resume = page.getByRole('button', { name: /Avery vs Riley.*Resume/ });
  await expect(resume).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Paused matches' })).toBeVisible();
  await resume.click();

  await expect(scoreRow(page, player).getByRole('cell')).toHaveText(['0', '0', '15']);
  await expect(scoreRow(page, opponent).getByRole('rowheader')).toContainText('Serving');
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect(scoreRow(page, player).getByRole('cell')).toHaveText(['0', '0', '0']);
  await expect(scoreRow(page, opponent).getByRole('cell')).toHaveText(['0', '0', '15']);
  await page.reload();
  await expect(scoreRow(page, player).getByRole('cell')).toHaveText(['0', '0', '0']);
  await expect(scoreRow(page, opponent).getByRole('cell')).toHaveText(['0', '0', '15']);
});

test('uses 44px quick tags and announces game-note saves', async ({ page }) => {
  await page.goto('/gametime');
  await configureMatch(page);
  await page.getByRole('button', { name: 'Start match' }).click();

  await page.getByRole('button', { name: player, exact: true }).click();
  await page.getByText('Point note and flags', { exact: true }).click();
  const quickTag = page.getByRole('button', { name: '#ForehandMiss', exact: true });
  await expect(quickTag).toBeVisible();
  const tagBox = await quickTag.boundingBox();
  expect(tagBox).not.toBeNull();
  expect(tagBox?.height ?? 0).toBeGreaterThanOrEqual(44);

  await page.getByRole('button', { name: 'Point, Game & Match Notes' }).click();
  await page.getByRole('button', { name: /game note/i }).click();
  await page.getByRole('textbox', { name: 'game note' }).fill('Serve pattern changed');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Game note saved!' })).toBeVisible();
});

test('finishes a short set and reconciles My Tennis with the points recorded on court', async ({ page }) => {
  await page.goto('/gametime');
  await configureMatch(page);
  await page.getByLabel('Match format').selectOption({ label: 'Other' });
  await page.getByLabel('Custom format').fill('2-game short set');
  await page.getByRole('button', { name: 'Start match' }).click();

  await recordPoint(page, player, 'Ace');
  // Hold the first game in four points, then break serve in five.
  for (let point = 0; point < 3; point++) {
    await recordPoint(page, player, 'Forced Error');
  }
  await expect(scoreRow(page, player).getByRole('cell')).toHaveText(['0', '1', '0']);
  await expect(scoreRow(page, opponent).getByRole('rowheader')).toContainText('Serving');
  await recordPoint(page, opponent, 'Ace');
  for (let point = 0; point < 4; point++) {
    await recordPoint(page, player, 'Forced Error');
  }

  await expect(page.getByRole('heading', { name: 'Match complete' })).toBeVisible();
  await expect(page.getByText('Avery wins! 1 – 0')).toBeVisible();
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'My Tennis' }).click();
  const overview = page.getByRole('tab', { name: 'Overview' });
  await expect(overview).toHaveAttribute('aria-selected', 'true');
  await overview.focus();
  await overview.press('ArrowRight');
  const history = page.getByRole('tab', { name: 'History (1)' });
  await expect(history).toBeFocused();
  await expect(history).toHaveAttribute('aria-selected', 'true');
  const panel = page.getByRole('tabpanel', { name: 'History (1)' });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('status')).toHaveText('Showing 1 of 1 matches');
  const match = panel.getByRole('listitem');
  await expect(match).toContainText('Avery vs Riley');
  await expect(match).toContainText('2–0');
  await expect(match).toContainText('Won');
  await expect(match).toContainText('9 logged points');
  const search = panel.getByRole('searchbox', { name: 'Search displayed opponents' });
  await search.fill('No such opponent');
  await expect(panel.getByRole('heading', { name: 'No opponents match this search' })).toBeVisible();
  await panel.getByRole('button', { name: 'Clear search' }).click();
  await match.getByRole('link', { name: 'Match details' }).click();
  const box = page.getByRole('region', { name: 'Match statistics' });
  for (const [label, playerPoints, opponentPoints] of [
    ['Points won', '8/9', '1/9'],
    ['Serve points won', '4/4', '1/5'],
    ['Return points won', '4/5', '0/4'],
  ]) {
    const cells = box.getByRole('row').filter({ has: page.getByRole('rowheader', { name: label, exact: true }) })
      .getByRole('cell');
    await expect(cells).toHaveCount(2);
    await expect(cells.nth(0)).toContainText(playerPoints);
    await expect(cells.nth(1)).toContainText(opponentPoints);
  }
});
