import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    const parent = context.parentURL;
    if (parent?.includes('/src/lib/')) {
      const base = specifier.startsWith('@/')
        ? new URL('../../' + specifier.slice(2), parent)
        : specifier.startsWith('.')
          ? new URL(specifier, parent)
          : null;
      if (base && !base.pathname.endsWith('.ts')) {
        base.pathname += '.ts';
        if (existsSync(base)) return nextResolve(base.href, context);
      }
    }
    return nextResolve(specifier, context);
  },
});

const {
  BACKUP_APP,
  BACKUP_VERSION,
  clearLocalMatchData,
  countCompletedLocalMatches,
  exportCourtEdgeBackup,
  importCourtEdgeBackup,
  parseCourtEdgeBackup,
} = await import('../src/lib/guest/matchBackup.ts');
const { shouldGateGuestNewMatch } = await import('../src/lib/guest/guestGate.ts');
const { formatMatchShareSummary } = await import('../src/lib/guest/matchShare.ts');
const { computeMatchAnalytics } = await import('../src/lib/analytics/index.ts');
hooks.deregister();

function createMemoryDb(seed = { matches: [], sets: [], games: [], points: [], notes: [] }) {
  const store = {
    matches: new Map(seed.matches.map((r) => [r.id, structuredClone(r)])),
    sets: new Map(seed.sets.map((r) => [r.id, structuredClone(r)])),
    games: new Map(seed.games.map((r) => [r.id, structuredClone(r)])),
    points: new Map(seed.points.map((r) => [r.id, structuredClone(r)])),
    notes: new Map(seed.notes.map((r) => [r.id, structuredClone(r)])),
  };

  const makeTable = (name) => ({
    async toArray() {
      return [...store[name].values()].map((r) => structuredClone(r));
    },
    async bulkPut(items) {
      for (const item of items) {
        store[name].set(item.id, structuredClone(item));
      }
    },
    async clear() {
      store[name].clear();
    },
  });

  const db = {
    matches: makeTable('matches'),
    sets: makeTable('sets'),
    games: makeTable('games'),
    points: makeTable('points'),
    notes: makeTable('notes'),
    async transaction(mode, tables, scope) {
      assert.ok(mode === 'r' || mode === 'rw');
      assert.equal(tables.length, 5);
      return scope();
    },
    snapshot() {
      return {
        matches: store.matches.size,
        sets: store.sets.size,
        games: store.games.size,
        points: store.points.size,
        notes: store.notes.size,
      };
    },
  };
  return db;
}

test('exportCourtEdgeBackup formats filename, metadata, and strips undo snapshots', async () => {
  const sourceDb = createMemoryDb({
    matches: [{
      id: 'm1',
      playerName: 'Alex Guest',
      opponentName: 'Sam Rival',
      date: '2026-12-12T10:00:00.000Z',
      surface: 'Hard',
      format: 'BEST_OF_3',
      status: 'COMPLETED',
      firstServer: 'PLAYER',
      synced: 0,
    }],
    sets: [{ id: 's1', matchId: 'm1', setNumber: 1, playerGames: 6, opponentGames: 3, tiebreak: false }],
    games: [{ id: 'g1', setId: 's1', matchId: 'm1', gameNumber: 1, server: 'PLAYER', isTiebreak: false }],
    points: [{
      id: 'p1',
      gameId: 'g1',
      matchId: 'm1',
      pointNumber: 1,
      server: 'PLAYER',
      winner: 'PLAYER',
      classification: 'ACE',
      isCritical: 0,
      timestamp: '2026-12-12T10:01:00.000Z',
      undo: { bigSnapshot: true },
    }],
    notes: [{ id: 'n1', matchId: 'm1', scope: 'MATCH', text: 'Good serve', createdAt: '2026-12-12T10:30:00.000Z' }],
  });

  const { filename, json } = await exportCourtEdgeBackup(sourceDb, new Date('2026-12-12T20:15:00.000Z'));
  assert.equal(filename, 'courtedge-match-2026-12-12.json');

  const parsed = parseCourtEdgeBackup(json);
  assert.equal(parsed.version, BACKUP_VERSION);
  assert.equal(parsed.app, BACKUP_APP);
  assert.equal(parsed.data.matches.length, 1);
  assert.equal(parsed.data.points[0].undo, undefined);
});

test('importCourtEdgeBackup performs valid round-trip and idempotent re-import', async () => {
  const sourceDb = createMemoryDb({
    matches: [{
      id: 'm-roundtrip',
      playerName: 'Guest Player',
      opponentName: 'Opponent',
      date: '2026-12-12T12:00:00.000Z',
      surface: 'Clay',
      format: 'BEST_OF_1',
      status: 'COMPLETED',
      firstServer: 'PLAYER',
      synced: 0,
    }],
    sets: [{ id: 's-1', matchId: 'm-roundtrip', setNumber: 1, playerGames: 6, opponentGames: 4, tiebreak: false }],
    games: [{ id: 'g-1', setId: 's-1', matchId: 'm-roundtrip', gameNumber: 1, server: 'PLAYER', isTiebreak: false }],
    points: [
      { id: 'pt-1', gameId: 'g-1', matchId: 'm-roundtrip', pointNumber: 1, server: 'PLAYER', winner: 'PLAYER', classification: 'WINNER', isCritical: 0, timestamp: '2026-12-12T12:01:00.000Z' },
      { id: 'pt-2', gameId: 'g-1', matchId: 'm-roundtrip', pointNumber: 2, server: 'PLAYER', winner: 'OPPONENT', classification: 'UNFORCED_ERROR', isCritical: 0, timestamp: '2026-12-12T12:02:00.000Z' },
    ],
    notes: [],
  });

  const { json } = await exportCourtEdgeBackup(sourceDb);
  const targetDb = createMemoryDb();

  const first = await importCourtEdgeBackup(json, targetDb);
  assert.deepEqual(first, { importedMatches: 1, importedPoints: 2 });
  assert.deepEqual(targetDb.snapshot(), { matches: 1, sets: 1, games: 1, points: 2, notes: 0 });

  // Re-importing the exact same backup must be idempotent (no duplicates)
  const second = await importCourtEdgeBackup(json, targetDb);
  assert.deepEqual(second, { importedMatches: 1, importedPoints: 2 });
  assert.deepEqual(targetDb.snapshot(), { matches: 1, sets: 1, games: 1, points: 2, notes: 0 });
});

test('importCourtEdgeBackup rejects malformed JSON and invalid backup schemas', async () => {
  const targetDb = createMemoryDb();
  await assert.rejects(() => importCourtEdgeBackup('{not-json', targetDb), /parse JSON/);
  await assert.rejects(() => importCourtEdgeBackup(JSON.stringify({ version: 99, app: 'CourtEdge', data: {} }), targetDb), /version/);
  await assert.rejects(() => importCourtEdgeBackup(JSON.stringify({ version: 1, app: 'OtherApp', data: {} }), targetDb), /signature/);
  await assert.rejects(() => importCourtEdgeBackup(JSON.stringify({
    version: 1,
    app: 'CourtEdge',
    data: { matches: [{ id: '' }], sets: [], games: [], points: [], notes: [] },
  }), targetDb), /valid string id/);
});

test('guest unlimited matches, share summary without raw JSON, and .txt with header text import', async () => {
  assert.equal(shouldGateGuestNewMatch({ isAuthenticated: false, completedMatchCount: 0 }), false);
  assert.equal(shouldGateGuestNewMatch({ isAuthenticated: false, completedMatchCount: 5 }), false);
  assert.equal(shouldGateGuestNewMatch({ isAuthenticated: true, completedMatchCount: 3 }), false);

  const db = createMemoryDb({
    matches: [{
      id: 'm-guest',
      playerName: 'Alex Guest',
      opponentName: 'Sam Rival',
      date: '2026-12-13T10:00:00.000Z',
      surface: 'Hard',
      format: 'BEST_OF_3',
      status: 'COMPLETED',
      winner: 'PLAYER',
      firstServer: 'PLAYER',
      synced: 0,
    }],
    sets: [{ id: 's-g', matchId: 'm-guest', setNumber: 1, playerGames: 6, opponentGames: 4, tiebreak: false, winner: 'PLAYER' }],
    games: [{ id: 'g-g', setId: 's-g', matchId: 'm-guest', gameNumber: 1, server: 'PLAYER', winner: 'PLAYER', isTiebreak: false }],
    points: [
      { id: 'p-g1', gameId: 'g-g', matchId: 'm-guest', pointNumber: 1, server: 'PLAYER', winner: 'PLAYER', classification: 'ACE', isCritical: 0, timestamp: '2026-12-13T10:01:00.000Z' },
    ],
    notes: [],
  });

  assert.equal(await countCompletedLocalMatches(db), 1);

  const analytics = computeMatchAnalytics({
    match: (await db.matches.toArray())[0],
    sets: await db.sets.toArray(),
    games: await db.games.toArray(),
    points: await db.points.toArray(),
    notes: [],
  });
  const summary = formatMatchShareSummary(analytics);
  assert.ok(summary.includes('CourtEdge Match Summary'));
  assert.ok(summary.includes('Serve points won:'));
  assert.ok(summary.includes('AI Coach Takeaway:'));
  assert.ok(!summary.includes('{') && !summary.includes('"version"'));

  // Simulate .txt backup import round-trip with human-readable header text above the JSON payload
  const { json } = await exportCourtEdgeBackup(db);
  const txtWithHeader = `${summary}\n\n${json}`;
  await clearLocalMatchData(db);
  assert.equal(await countCompletedLocalMatches(db), 0);
  const reimported = await importCourtEdgeBackup(txtWithHeader, db);
  assert.equal(reimported.importedMatches, 1);
  assert.equal(await countCompletedLocalMatches(db), 1);
});
