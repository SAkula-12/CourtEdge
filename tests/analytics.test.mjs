import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// Use a small read-only adapter for loader queries. The browser gate separately
// verifies real IndexedDB, transaction behavior, and local-data deletion.
const rows = { matches: [], sets: [], games: [], points: [], notes: [] };
function collection(select) {
  return {
    toArray: async () => structuredClone(select()),
    reverse: () => collection(() => select().reverse()),
  };
}
let reads = 0;
let transactions = 0;
const db = Object.fromEntries(Object.keys(rows).map((table) => [table, {
  async get(id) {
    reads++;
    return structuredClone(rows[table].find((row) => row.id === id));
  },
  async toArray() {
    reads++;
    return structuredClone(rows[table]);
  },
  orderBy: (index) => collection(() => rows[table].slice().sort((a, b) => String(a[index]).localeCompare(String(b[index])))),
  where: (index) => ({
    equals: (value) => collection(() => rows[table].filter((row) => row[index] === value)),
    equalsIgnoreCase: (value) => collection(() => rows[table].filter((row) => String(row[index]).toLowerCase() === value.toLowerCase())),
    anyOf: (values) => collection(() => rows[table].filter((row) => values.includes(row[index]))),
  }),
}]));
db.transaction = async (mode, ...args) => {
  assert.equal(mode, 'r');
  assert.deepEqual(args[0], Object.values(db).filter(table => table !== db.transaction));
  transactions++;
  return args.at(-1)();
};

const dbAlias = 'courtedge-analytics-test:db';
globalThis[dbAlias] = db;
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@/lib/db') return { url: dbAlias, shortCircuit: true };
    const parent = context.parentURL;
    if (parent?.includes('/src/lib/analytics/')) {
      const base = specifier.startsWith('@/') ? new URL('../../' + specifier.slice(2), parent)
        : specifier.startsWith('.') ? new URL(specifier, parent) : null;
      if (base && !base.pathname.endsWith('.ts')) {
        base.pathname += '.ts';
        if (existsSync(base)) return nextResolve(base.href, context);
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    return url === dbAlias
      ? { format: 'module', source: 'export const db = globalThis["courtedge-analytics-test:db"];', shortCircuit: true }
      : nextLoad(url, context);
  },
});

const {
  buildProportion, computeCareerAnalytics, computeMatchAnalytics, filterMatchBundles,
  formatAnalyticsPlayerName, parsePointFlags, replayMatchTimeline, resolveMatchOutcome,
  safeDiv, tiebreakServerForPoint, twoProportionZTest, wilsonInterval95,
} = await import('../src/lib/analytics/index.ts');
const { isValidMatchId, loadAllMatchBundles, loadMatchBundleById } =
  await import('../src/lib/analytics/loader.ts');
hooks.deregister();

const P = 'PLAYER';
const O = 'OPPONENT';
const date = '2026-11-01T10:00:00.000Z';
const match = (overrides = {}) => ({
  id: 'match-1', playerName: 'Test Player', opponentName: 'Test Opponent', date,
  surface: 'HARD', format: 'BEST_OF_3', status: 'IN_PROGRESS', firstServer: P, synced: 0,
  ...overrides,
});
const set = (overrides = {}) => ({
  id: 'set-1', matchId: 'match-1', setNumber: 1, playerGames: 0, opponentGames: 0,
  tiebreak: false, ...overrides,
});
const game = (overrides = {}) => ({
  id: 'game-1', matchId: 'match-1', setId: 'set-1', gameNumber: 1, server: P,
  isTiebreak: false, ...overrides,
});
const point = (pointNumber, overrides = {}) => ({
  id: 'point-' + pointNumber, matchId: 'match-1', gameId: 'game-1', pointNumber,
  server: P, winner: P, classification: 'WINNER', isCritical: 0, timestamp: date,
  ...overrides,
});
const bundle = (overrides = {}) => ({
  match: match(), sets: [set()], games: [game()], points: [], notes: [], ...overrides,
});
const near = (actual, expected, within = 0.0001) => {
  assert.ok(Math.abs(actual - expected) < within, 'expected ' + actual + ' near ' + expected);
};

test('proportions distinguish no sample from 0% and use Wilson intervals', () => {
  assert.equal(safeDiv(1, 0), null);
  assert.equal(safeDiv(Infinity, 1), null);
  assert.equal(wilsonInterval95(0, 0), null);
  const empty = buildProportion(0, 0);
  assert.equal(empty.pct, null);
  assert.equal(empty.ci95, null);
  assert.equal(empty.lowSample, false);
  const observedZero = buildProportion(0, 10);
  assert.equal(observedZero.pct, 0);
  assert.equal(observedZero.lowSample, true);
  near(observedZero.ci95.lower, 0);
  near(observedZero.ci95.upper, 0.27754);
  const half = buildProportion(5, 10);
  near(half.ci95.lower, 0.23659);
  near(half.ci95.upper, 0.76341);
  assert.equal(buildProportion(9, 15).lowSample, false);
});

test('trend significance gates both point samples and practical difference', () => {
  assert.equal(twoProportionZTest(29, 39, 9, 40).significant, false);
  assert.equal(twoProportionZTest(550, 1000, 510, 1000).significant, false);
  assert.equal(twoProportionZTest(500, 1000, 500, 1000).significant, false);
  assert.equal(twoProportionZTest(40, 40, 40, 40).z, 0);
  assert.equal(twoProportionZTest(30, 40, 10, 40).significant, true);
  assert.equal(twoProportionZTest(0, 0, 10, 40).deltaPct, null);
});

test('forfeit and abandon outcomes never assign a game or set from a match-level outcome', () => {
  const won = resolveMatchOutcome(match({ status: 'COMPLETED', completionReason: 'OPPONENT_FORFEIT', winner: O }), [set()], [game()]);
  assert.equal(won.bucket, 'FORFEIT_WIN');
  assert.equal(won.setsWon, 0);
  assert.equal(won.gamesWon, 0);
  assert.equal(resolveMatchOutcome(match({ status: 'COMPLETED', completionReason: 'PLAYER_FORFEIT' }), [], []).bucket, 'FORFEIT_LOSS');
  assert.equal(resolveMatchOutcome(match({ status: 'COMPLETED', completionReason: 'CANCEL', winner: P }), [], []).bucket, 'ABANDONED');
  assert.equal(resolveMatchOutcome(match({ status: ' in-progress ', winner: P }), [], []).outcome, null);
  assert.equal(resolveMatchOutcome(match({ status: 'SUSPENDED', winner: P }), [], []).outcome, null);
});

test('natural and legacy outcomes infer from persisted set or game evidence', () => {
  const completed = match({ status: 'COMPLETED', format: 'BEST_OF_1', targetGames: 4 });
  const games = Array.from({ length: 4 }, (_, i) => game({ id: 'g' + i, gameNumber: i + 1, winner: P }));
  assert.equal(resolveMatchOutcome(completed, [], []).outcome, null);
  assert.equal(resolveMatchOutcome(completed, [set({ winner: P })], games).outcomeSource, 'SET_WINNERS');
  const legacy = resolveMatchOutcome(completed, [set()], games);
  assert.equal(legacy.outcome, 'WIN');
  assert.equal(legacy.outcomeSource, 'INFERRED_SETS');
  assert.equal(legacy.gamesWon, 4);
  const onlySet = resolveMatchOutcome(completed, [set({ winner: P, playerGames: 4 })], []);
  assert.equal(onlySet.gamesWon, 0);
  assert.equal(onlySet.setScoreLines[0].displayScore, '4–0');
});

test('completed legacy results reconcile missing set winners alongside stored winners', () => {
  const completed = match({ status: 'COMPLETED', format: 'BEST_OF_3', targetGames: 4 });
  const sets = [
    set({ winner: P }),
    set({ id: 'set-2', setNumber: 2 }),
    set({ id: 'set-3', setNumber: 3 }),
  ];
  const games = sets.flatMap((row) => Array.from({ length: 4 }, (_, i) =>
    game({ id: row.id + '-game-' + i, setId: row.id, gameNumber: i + 1, winner: row.winner ?? O }),
  ));

  const result = resolveMatchOutcome(completed, sets, games);
  assert.equal(result.outcome, 'LOSS');
  assert.equal(result.outcomeSource, 'INFERRED_SETS');
  assert.deepEqual([result.setsWon, result.setsLost], [1, 2]);
  assert.deepEqual(result.setScoreLines.map((line) => [line.winner, line.isCompleted]), [[P, true], [O, true], [O, true]]);

  const forfeit = resolveMatchOutcome({ ...completed, completionReason: 'PLAYER_FORFEIT' }, sets, games.slice(0, 7));
  assert.deepEqual([forfeit.setsWon, forfeit.setsLost], [1, 0]);
  assert.equal(forfeit.setScoreLines[1].isCompleted, false);
});

test('replay sorts by set, game and point, excludes unrelated and duplicate rows, and does not mutate inputs', () => {
  const sets = [set({ id: 'set-2', setNumber: 2 }), set(), set({ matchId: 'other' })];
  const games = [game({ id: 'g2', setId: 'set-2' }), game(), game({ id: 'orphan', setId: 'no-set' })];
  const points = [point(3, { id: 'later', gameId: 'g2' }), point(2, { timestamp: 'invalid' }), point(1),
    point(1), point(4, { gameId: 'no-game' })];
  const inputs = structuredClone([sets, games, points]);
  const actual = replayMatchTimeline(match(), sets, games, points);
  assert.deepEqual(actual.points.map(p => p.id), ['point-1', 'point-2', 'later']);
  assert.equal(actual.integrity.orphanedRecords, 3);
  assert.ok(actual.integrity.anomalies >= 1);
  assert.equal(actual.integrity.invalidTimestamps, 1);
  assert.deepEqual([sets, games, points], inputs);
});

test('ordinary game replay distinguishes deuce and advantage from a no-ad deciding point', () => {
  const winners = [P, O, P, O, P, O, P, O, O, O];
  const points = winners.map((winner, i) => point(i + 1, { winner }));
  const ad = replayMatchTimeline(match(), [set()], [game({ winner: O })], points);
  assert.equal(ad.points[6].prePointScore.isDeuce, true);
  assert.equal(ad.points[7].prePointScore.advantage, P);
  assert.equal(ad.points[8].prePointScore.isDeuce, true);
  assert.equal(ad.points[9].prePointScore.advantage, O);
  const noAd = computeMatchAnalytics(bundle({ match: match({ scoringFormat: 'no-ad' }), points: points.slice(0, 7) }));
  assert.equal(noAd.pressure.noAdDecidingPoints.denominator, 1);
  assert.equal(noAd.pressure.noAdDecidingPoints.numerator, 1);
});

test('tiebreak rotation uses the persisted serve pattern, and a legacy match tiebreak does not count as a game', () => {
  assert.deepEqual(Array.from({ length: 7 }, (_, i) => tiebreakServerForPoint(i, P)), [P, O, O, P, P, O, O]);
  const sets = [set({ tiebreak: true, winner: P })];
  const games = [game({ isTiebreak: true, winner: P })];
  const points = Array.from({ length: 10 }, (_, i) => point(i + 1, { server: tiebreakServerForPoint(i, P) }));
  const analytics = computeMatchAnalytics(bundle({ sets, games, points }));
  assert.equal(analytics.outcome.gamesWon, 0);
  assert.equal(analytics.outcome.setScoreLines[0].displayScore, '[10–0]');
  assert.equal(analytics.pressure.matchTiebreaksWon.numerator, 1);
  assert.equal(analytics.timeline.games[0].isMatchTiebreak, true);
  assert.equal(resolveMatchOutcome(match(), sets, games).setScoreLines[0].tiebreakPoints, null);
  assert.equal(tiebreakServerForPoint(5, P), O);
});

test('unknown and invalid classifications still count as real points without entering classified denominators', () => {
  const points = [
    point(1, { shotType: 'FOREHAND' }),
    point(2, { classification: 'ACE', winner: O }),
    point(3, { classification: 'DOUBLE_FAULT', winner: P }),
    point(4, { classification: 'unknown', winner: O }),
    point(5, { classification: 'UNFORCED_ERROR', shotType: 'LOB', winner: O, server: O }),
  ];
  const actual = computeMatchAnalytics(bundle({ points }));
  assert.equal(actual.totalPoints, 5);
  assert.equal(actual.classifications.classifiedPoints, 2);
  assert.equal(actual.classifications.playerWinnerRate.denominator, 2);
  assert.equal(actual.classifications.playerUeRate.denominator, 2);
  assert.equal(actual.classifications.partialLog, true);
  assert.equal(actual.serveReturn.servicePoints.denominator, 4);
  assert.equal(actual.serveReturn.returnPoints.denominator, 1);
  assert.equal(actual.integrity.invalidAces, 1);
  assert.equal(actual.integrity.invalidDoubleFaults, 1);
  assert.equal(actual.playerShotBreakdown.taggedWinners, 1);
});

test('flags deduplicate recognized tags and notes preserve local plain text and relationship context', () => {
  assert.deepEqual(parsePointFlags('{broken json'), []);
  assert.deepEqual(parsePointFlags('["CRITICAL","UNKNOWN","CRITICAL"]'), ['CRITICAL']);
  const pointNote = point(1, { note: ' Serve wide\r\n then reset\u0000 ', flags: '["IMPORTANT","IMPORTANT"]', isCritical: 1 });
  const note = { id: 'note-1', matchId: 'match-1', scope: 'GAME', scopeRefId: 'game-1', text: 'Stay patient', createdAt: date };
  const actual = computeMatchAnalytics(bundle({ points: [pointNote], notes: [note, { ...note, id: 'other', matchId: 'other-match' }] }));
  assert.equal(actual.flags.totalFlaggedPoints, 1);
  assert.equal(actual.flags.criticalCount, 0);
  assert.equal(actual.flags.importantCount, 1);
  assert.equal(actual.notes.totalNotes, 2);
  assert.equal(actual.notes.items.find(n => n.scope === 'GAME').gameNumber, 1);
  assert.equal(actual.notes.items.find(n => n.scope === 'POINT').text, 'Serve wide\n then reset');
});

test('player display name requires an adult age and matching local profile', () => {
  const name = 'Taylor Example';
  const parentConsent = { status: 'APPROVED', permissions: { publicNameDisplay: true } };
  assert.equal(formatAnalyticsPlayerName(name, { name, isMinor: false, age: 16, parentConsent }), 'Taylor E.');
  assert.equal(formatAnalyticsPlayerName(name, { name, isMinor: false }), 'Taylor E.');
  assert.equal(formatAnalyticsPlayerName(name, { name, isMinor: false, age: 24 }), name);
  assert.equal(formatAnalyticsPlayerName(name, { name: 'Jordan Example', isMinor: false, age: 24 }), 'Taylor E.');
  assert.equal(formatAnalyticsPlayerName(''), 'Player');
});

test('history filters normalized cohorts and opponents, inclusive dates, and deliberate abandonment scope', () => {
  const matches = [
    bundle({ match: match({ id: 'in-range', date: '2026-11-07T23:59:59.999Z', playerName: ' Test   Player ', opponentName: ' TEST   OPPONENT ', status: 'completed' }) }),
    bundle({ match: match({ id: 'cancelled', date: '2026-11-07T12:00:00Z', completionReason: 'CANCEL' }) }),
    bundle({ match: match({ id: 'old', date: '2026-11-01T09:00:00Z', status: 'SUSPENDED' }) }),
  ];
  const ids = (filter) => filterMatchBundles(matches, filter).map(b => b.match.id);
  assert.deepEqual(ids({ datePreset: 'CUSTOM', customStartDate: '2026-11-07', customEndDate: '2026-11-07', opponent: 'test opponent', playerCohort: 'test player' }), ['in-range']);
  assert.deepEqual(ids({ statusFilter: 'ALL', sortOrder: 'oldest' }), ['old', 'cancelled', 'in-range']);
  assert.deepEqual(ids({ statusFilter: 'COMPLETED_ONLY' }), ['in-range']);
});

function trendFixture(id, winsOnCourt, unknown = false) {
  const date = '2026-11-' + String(id).padStart(2, '0') + 'T10:00:00.000Z';
  const games = Array.from({ length: 5 }, (_, i) => game({ id: 'g' + i, gameNumber: i + 1, winner: winsOnCourt ? P : O }));
  const points = games.flatMap(g => Array.from({ length: 4 }, (_, i) => point(i + 1, {
    id: g.id + '-p' + i, gameId: g.id, winner: winsOnCourt ? P : O,
    classification: unknown ? '' : 'WINNER',
  })));
  const result = bundle({ match: match({ date, status: 'COMPLETED', winner: winsOnCourt ? P : O }), games, points });
  for (const record of [result.match, ...result.sets, ...result.games, ...result.points]) {
    if ('matchId' in record) record.matchId = 'm' + id;
    else record.id = 'm' + id;
  }
  return result;
}

test('career counts decided outcomes separately and gates each trend by matches and eligible observations', () => {
  const active = trendFixture(6, true);
  active.match.status = 'SUSPENDED';
  const forfeit = bundle({ match: match({ id: 'forfeit', status: 'COMPLETED', completionReason: 'OPPONENT_FORFEIT', date: '2026-11-07T10:00:00Z' }), sets: [], games: [] });
  const matches = [trendFixture(1, false), trendFixture(2, false), trendFixture(3, false), trendFixture(4, true, true), trendFixture(5, true), active, forfeit];
  const actual = computeCareerAnalytics(matches, { recentWindowSize: 2 });
  assert.equal(actual.matchesDecided, 6);
  assert.equal(actual.matchWinPct.pct, 50);
  assert.equal(actual.statusBreakdown.forfeitWins, 1);
  assert.equal(actual.statusBreakdown.suspendedCount, 1);
  assert.equal(actual.totalPointsWon.denominator, 120);
  assert.deepEqual(actual.trends.recentMatchIds, ['m5', 'm4']);
  assert.deepEqual(actual.trends.priorMatchIds, ['m3', 'm2', 'm1']);
  const points = actual.trends.metrics.find(metric => metric.id === 'total_points_won');
  assert.equal(points.meetsGate, true);
  assert.equal(points.direction, 'UP');
  assert.equal(actual.trends.metrics.find(metric => metric.id === 'player_winner_rate').meetsGate, true);
  assert.deepEqual(actual.excludedPartialLogMatchIds, ['m4']);
  assert.equal(actual.classifications.playerWinnerRate.denominator, 100);
  const small = computeCareerAnalytics(matches, { recentWindowSize: 1 });
  assert.equal(small.trends.hasEnoughMatches, false);
});

test('loader groups selected rows, strips Undo snapshots without writes, and rejects invalid IDs before reading', async () => {
  rows.matches = [match({ status: 'COMPLETED' }), match({ id: 'legacy', status: ' completed ' }), match({ id: 'cancel', status: 'COMPLETED', completionReason: ' CANCEL ' })];
  rows.sets = [set(), set({ id: 'orphan', matchId: 'unknown' })];
  rows.games = [game()];
  rows.points = [
    point(1, { undo: { sentinel: true }, unknownField: 'unrelated', note: 'a'.repeat(9000) }),
    point(2, { winner: 'UNKNOWN' }),
    point(3, { pointNumber: -1 }),
  ];
  rows.notes = [{ id: 'n1', matchId: 'match-1', scope: 'MATCH', text: 'synthetic', createdAt: date }];
  assert.equal(isValidMatchId('abc_123-Z'), true);
  assert.equal(isValidMatchId('../other'), false);
  assert.equal(isValidMatchId('X'.repeat(129)), false);
  reads = 0;
  transactions = 0;
  assert.equal(await loadMatchBundleById('../other'), null);
  assert.equal(reads, 0);
  assert.equal(transactions, 0);
  assert.equal(await loadMatchBundleById('missing'), null);
  const selected = await loadMatchBundleById('match-1');
  assert.deepEqual(selected.sets.map(s => s.id), ['set-1']);
  assert.deepEqual(selected.notes.map(n => n.id), ['n1']);
  assert.equal(Object.hasOwn(selected.points[0], 'undo'), false);
  assert.equal(Object.hasOwn(selected.points[0], 'unknownField'), false);
  assert.equal(selected.points[0].note.length, 4000);
  assert.deepEqual(selected.points.map(p => p.id), ['point-1']);
  assert.equal(selected.rejectedRecords, 2);
  assert.ok(computeMatchAnalytics(selected).integrity.anomalies >= 2);

  assert.deepEqual(rows.points[0].undo, { sentinel: true });
  const completed = await loadAllMatchBundles({ statusFilter: 'COMPLETED_ONLY' });
  assert.deepEqual(completed.map(b => b.match.id).sort(), ['legacy', 'match-1']);
  assert.equal(transactions, 3);
});

test('pressure uses pre-point receiver opportunities without counting tiebreak returns as break points', () => {
  const ownHold = game({ id: 'hold', gameNumber: 1, winner: P });
  const breakWon = game({ id: 'break', gameNumber: 2, server: O, winner: P });
  const tiebreak = game({ id: 'tb', gameNumber: 3, isTiebreak: true, winner: P });
  const points = [
    ...[O, O, O, P, P, P, P, P].map((winner, i) => point(i + 1, { id: 'hold-' + i, gameId: 'hold', winner })),
    ...[P, P, P, P].map((winner, i) => point(i + 1, { id: 'break-' + i, gameId: 'break', server: O, winner })),
    ...Array.from({ length: 7 }, (_, i) => point(i + 1, { id: 'tb-' + i, gameId: 'tb', server: tiebreakServerForPoint(i, P) })),
  ];
  const actual = computeMatchAnalytics(bundle({ games: [ownHold, breakWon, tiebreak], points }));
  const pressure = actual.pressure;
  assert.deepEqual([pressure.breakPointsFaced.numerator, pressure.breakPointsFaced.denominator], [3, 3]);
  assert.deepEqual([pressure.breakPointsCreated.numerator, pressure.breakPointsCreated.denominator], [1, 1]);
  assert.deepEqual([pressure.tiebreakPoints.numerator, pressure.tiebreakPoints.denominator], [7, 7]);
  assert.equal(actual.serveReturn.serviceGamesHeld.denominator, 1);
  assert.equal(actual.serveReturn.returnGamesBroken.denominator, 1);
});

test('momentum response metrics count only contiguous, evidence-backed break-backs and post-error points', () => {
  const broken = game({ id: 'broken', gameNumber: 1, server: P, winner: O });
  const breakBack = game({ id: 'break-back', gameNumber: 2, server: O, winner: P });
  const brokenAgain = game({ id: 'broken-again', gameNumber: 3, server: P, winner: O });
  const gap = game({ id: 'gap', gameNumber: 5, server: O, winner: P });
  const points = [
    ...[O, O, P, O].map((winner, index) => point(index + 1, { id: `broken-${index}`, gameId: 'broken', winner, classification: index === 1 ? 'UNFORCED_ERROR' : 'WINNER' })),
    ...[P, P, P, P].map((winner, index) => point(index + 1, { id: `back-${index}`, gameId: 'break-back', server: O, winner })),
    ...[P, P, P, P].map((winner, index) => point(index + 1, { id: `gap-${index}`, gameId: 'gap', server: O, winner })),
  ];
  const actual = computeMatchAnalytics(bundle({ games: [broken, breakBack, brokenAgain, gap], points })).momentum;
  assert.deepEqual([actual.immediateBreakBack.numerator, actual.immediateBreakBack.denominator], [1, 1]);
  assert.deepEqual([actual.bounceBackAfterPlayerUe.numerator, actual.bounceBackAfterPlayerUe.denominator], [1, 1]);
});

function customTrendMatch(id, { setsWon, setsLost, serviceGamesHeld, serviceGamesLost, returnGamesBroken, returnGamesLost, bpConverted, bpMissed, bpSaved, bpLost }) {
  const dateStr = '2026-11-' + String(id).padStart(2, '0') + 'T10:00:00.000Z';
  const matchId = 'tm-' + id;
  const sets = [];
  for (let i = 0; i < setsWon; i++) {
    sets.push(set({ id: `${matchId}-sw-${i}`, matchId, setNumber: sets.length + 1, winner: P }));
  }
  for (let i = 0; i < setsLost; i++) {
    sets.push(set({ id: `${matchId}-sl-${i}`, matchId, setNumber: sets.length + 1, winner: O }));
  }
  const setId = sets[0]?.id ?? `${matchId}-s1`;
  const games = [];
  const points = [];
  let gameNum = 1;

  const addGame = (server, winner, withBreakPoints) => {
    const gId = `${matchId}-g-${gameNum}`;
    games.push(game({ id: gId, matchId, setId, gameNumber: gameNum++, server, winner }));
    if (withBreakPoints === 'BP_CONVERTED') {
      // Server O, Receiver P gets 0-40 (3 break points? No, 1 BP on 30-40 or 0-40 -> 30-40 is 1 BP if P wins)
      // 0-15 (P), 15-15 (O), 15-30 (P), 30-30 (O), 30-40 (P -> BP!), P wins -> 1/1 BP converted
      [P, O, P, O, P, P].forEach((w, idx) => points.push(point(idx + 1, { id: `${gId}-p-${idx}`, matchId, gameId: gId, server, winner: w })));
    } else if (withBreakPoints === 'BP_MISSED') {
      // Server O, P gets 30-40 (BP), O wins 3 points -> 0/1 BP converted
      [P, O, P, O, P, O, O, O].forEach((w, idx) => points.push(point(idx + 1, { id: `${gId}-p-${idx}`, matchId, gameId: gId, server, winner: w })));
    } else if (withBreakPoints === 'BP_SAVED') {
      // Server P, O gets 30-40 (BP), P wins 3 points -> 1/1 BP saved
      [O, P, O, P, O, P, P, P].forEach((w, idx) => points.push(point(idx + 1, { id: `${gId}-p-${idx}`, matchId, gameId: gId, server, winner: w })));
    } else if (withBreakPoints === 'BP_LOST') {
      // Server P, O gets 30-40 (BP), O wins -> 0/1 BP saved
      [O, P, O, P, O, O].forEach((w, idx) => points.push(point(idx + 1, { id: `${gId}-p-${idx}`, matchId, gameId: gId, server, winner: w })));
    } else {
      for (let i = 0; i < 4; i++) {
        points.push(point(i + 1, { id: `${gId}-p-${i}`, matchId, gameId: gId, server, winner }));
      }
    }
  };

  for (let i = 0; i < serviceGamesHeld; i++) {
    addGame(P, P, i < bpSaved ? 'BP_SAVED' : null);
  }
  for (let i = 0; i < serviceGamesLost; i++) {
    addGame(P, O, i < bpLost ? 'BP_LOST' : null);
  }
  for (let i = 0; i < returnGamesBroken; i++) {
    addGame(O, P, i < bpConverted ? 'BP_CONVERTED' : null);
  }
  for (let i = 0; i < returnGamesLost; i++) {
    addGame(O, O, i < bpMissed ? 'BP_MISSED' : null);
  }

  return bundle({
    match: match({ id: matchId, date: dateStr, status: 'COMPLETED', winner: setsWon >= setsLost ? P : O }),
    sets,
    games,
    points,
  });
}

test('Return Break % trend uses returnGamesBroken rather than serviceGamesBroken', () => {
  // Prior: 2 matches, player holds all 6 service games each (0% serviceGamesBroken), breaks 0/6 return games each (0% returnGamesBroken)
  // Recent: 2 matches, player holds all 6 service games each (0% serviceGamesBroken), breaks 6/6 return games each (100% returnGamesBroken)
  // If Return Break % wrongly read serviceGamesBroken, both recent and prior would be 0% (FLAT).
  const prior1 = customTrendMatch(1, { setsWon: 1, setsLost: 1, serviceGamesHeld: 6, serviceGamesLost: 0, returnGamesBroken: 0, returnGamesLost: 6, bpConverted: 0, bpMissed: 0, bpSaved: 0, bpLost: 0 });
  const prior2 = customTrendMatch(2, { setsWon: 1, setsLost: 1, serviceGamesHeld: 6, serviceGamesLost: 0, returnGamesBroken: 0, returnGamesLost: 6, bpConverted: 0, bpMissed: 0, bpSaved: 0, bpLost: 0 });
  const recent1 = customTrendMatch(3, { setsWon: 2, setsLost: 0, serviceGamesHeld: 6, serviceGamesLost: 0, returnGamesBroken: 6, returnGamesLost: 0, bpConverted: 0, bpMissed: 0, bpSaved: 0, bpLost: 0 });
  const recent2 = customTrendMatch(4, { setsWon: 2, setsLost: 0, serviceGamesHeld: 6, serviceGamesLost: 0, returnGamesBroken: 6, returnGamesLost: 0, bpConverted: 0, bpMissed: 0, bpSaved: 0, bpLost: 0 });

  const career = computeCareerAnalytics([prior1, prior2, recent1, recent2], { recentWindowSize: 2 });
  assert.equal(career.trends.metrics.some(m => m.id === 'service_games_broken'), false);
  const retBreak = career.trends.metrics.find(m => m.id === 'return_games_broken');
  assert.ok(retBreak);
  assert.equal(retBreak.label, 'Return Break %');
  assert.equal(retBreak.recent.numerator, 12);
  assert.equal(retBreak.recent.denominator, 12);
  assert.equal(retBreak.recent.pct, 100);
  assert.equal(retBreak.prior.numerator, 0);
  assert.equal(retBreak.prior.denominator, 12);
  assert.equal(retBreak.prior.pct, 0);
  assert.equal(retBreak.meetsGate, true);
  assert.equal(retBreak.direction, 'UP');
});

test('all trend metrics use the same 40-point window gate without metric-specific thresholds', () => {
  const prior1 = customTrendMatch(1, { setsWon: 0, setsLost: 1, serviceGamesHeld: 2, serviceGamesLost: 2, returnGamesBroken: 0, returnGamesLost: 6, bpConverted: 0, bpMissed: 4, bpSaved: 0, bpLost: 2 });
  const prior2 = customTrendMatch(2, { setsWon: 0, setsLost: 1, serviceGamesHeld: 2, serviceGamesLost: 2, returnGamesBroken: 0, returnGamesLost: 6, bpConverted: 0, bpMissed: 4, bpSaved: 0, bpLost: 2 });
  const recent1 = customTrendMatch(3, { setsWon: 1, setsLost: 0, serviceGamesHeld: 4, serviceGamesLost: 0, returnGamesBroken: 6, returnGamesLost: 0, bpConverted: 4, bpMissed: 0, bpSaved: 2, bpLost: 0 });
  const recent2 = customTrendMatch(4, { setsWon: 1, setsLost: 0, serviceGamesHeld: 4, serviceGamesLost: 0, returnGamesBroken: 6, returnGamesLost: 0, bpConverted: 4, bpMissed: 0, bpSaved: 2, bpLost: 0 });

  const career = computeCareerAnalytics([prior1, prior2, recent1, recent2], { recentWindowSize: 2 });
  const byId = Object.fromEntries(career.trends.metrics.map(m => [m.id, m]));

  for (const metric of career.trends.metrics) {
    assert.equal(metric.recent.minSample, 40);
    assert.equal(metric.prior.minSample, 40);
  }
});

test('small match, set, game and BP windows remain neutral despite strong apparent differences', () => {
  const prior = trendFixture(1, false);
  const recent = trendFixture(2, true);
  const career = computeCareerAnalytics([prior, recent], { recentWindowSize: 1 });

  assert.equal(career.trends.hasEnoughMatches, false);
  for (const metric of career.trends.metrics) {
    assert.equal(metric.meetsGate, false);
    assert.equal(metric.direction, 'FLAT');
  }
  const matchWin = career.trends.metrics.find(m => m.id === 'match_win');
  assert.equal(matchWin.zTest.significant, false);
  assert.equal(matchWin.recent.pct, 100);
  assert.equal(matchWin.prior.pct, 0);
});

test('exact 40-point and 2-match minimum can trend only with significance and effect gates', () => {
  const prior1 = trendFixture(1, false);
  const prior2 = trendFixture(2, false);
  const recent1 = trendFixture(3, true);
  const recent2 = trendFixture(4, true);
  const career = computeCareerAnalytics([prior1, prior2, recent1, recent2], { recentWindowSize: 2 });
  const total = career.trends.metrics.find(m => m.id === 'total_points_won');

  assert.equal(total.recent.numerator, 40);
  assert.equal(total.recent.denominator, 40);
  assert.equal(total.prior.numerator, 0);
  assert.equal(total.prior.denominator, 40);
  assert.equal(total.meetsGate, true);
  assert.equal(total.zTest.significant, true);
  assert.equal(total.direction, 'UP');
});

test('below-gate trend samples stay neutral with preserved numeric counts', () => {
  const prior = trendFixture(1, false);
  const recent = trendFixture(2, true);
  const career = computeCareerAnalytics([prior, recent], { recentWindowSize: 1 });
  const total = career.trends.metrics.find(m => m.id === 'total_points_won');

  assert.equal(total.recent.numerator, 20);
  assert.equal(total.recent.denominator, 20);
  assert.equal(total.prior.numerator, 0);
  assert.equal(total.prior.denominator, 20);
  assert.equal(total.recent.pct, 100);
  assert.equal(total.prior.pct, 0);
  assert.equal(total.meetsGate, false);
  assert.equal(total.direction, 'FLAT');
  assert.equal(total.zTest.significant, false);
});
