import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import ts from 'typescript';

// Exercise the real store in Node. This adapter checks persisted records and
// rollback semantics. Browser tests are still needed for actual IndexedDB.
const tables = ['matches', 'sets', 'games', 'points', 'notes'];
const rows = Object.fromEntries(tables.map((table) => [table, new Map()]));
let failWriteTo;

function makeTable(name) {
  const records = rows[name];
  return {
    async add(row) {
      if (name === failWriteTo) throw new Error('Simulated storage failure');
      records.set(row.id, structuredClone(row));
      return row.id;
    },
    async get(id) {
      return structuredClone(records.get(id));
    },
    async update(id, fields) {
      if (!records.has(id)) return 0;
      records.set(id, structuredClone({ ...records.get(id), ...fields }));
      return 1;
    },
    async delete(id) {
      records.delete(id);
    },
    async toArray() {
      return structuredClone([...records.values()]);
    },
    where(field) {
      return {
        equals(value) {
          const matches = () => [...records.values()].filter((row) => row[field] === value);
          return {
            count: async () => matches().length,
            toArray: async () => structuredClone(matches()),
            sortBy: async (key) => structuredClone(matches().sort((a, b) => a[key] - b[key])),
            delete: async () => matches().forEach((row) => records.delete(row.id)),
          };
        },
      };
    },
  };
}

const db = Object.fromEntries(tables.map((name) => [name, makeTable(name)]));
db.transaction = async (_mode, _tables, perform) => {
  const before = structuredClone(rows);
  try {
    return await perform();
  } catch (error) {
    for (const table of tables) {
      rows[table].clear();
      for (const [id, row] of before[table]) rows[table].set(id, row);
    }
    throw error;
  }
};

const dbModule = 'courtedge-test:db';
globalThis[dbModule] = db;
const modelsModule = new URL('../src/models/types.ts', import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@/lib/db') return { url: dbModule, shortCircuit: true };
    if (specifier === '@/models/types') {
      return nextResolve(modelsModule, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === dbModule) {
      return { format: 'module', source: 'export const db = globalThis["courtedge-test:db"];', shortCircuit: true };
    }
    if (url === modelsModule) {
      const source = ts.transpileModule(readFileSync(new URL(url), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.ESNext },
      }).outputText;
      return { format: 'module', source, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
const { useMatchStore } = await import('../src/stores/matchStore.ts');
const { PointClassification } = await import('../src/models/types.ts');
hooks.deregister();

const state = useMatchStore.getState;
const defaults = {
  playerName: 'Player',
  opponentName: 'Opponent',
  format: 'BEST_OF_1',
  surface: 'HARD',
  firstServer: 'PLAYER',
  tiebreakProcedure: 'standard',
  thirdSetFormat: 'full-set',
  scoringFormat: 'ad',
};

async function start(overrides = {}) {
  for (const table of tables) rows[table].clear();
  state().resetMatch();
  await state().confirmSetup({ ...defaults, ...overrides });
}

async function point(winner) {
  state().selectPointWinner(winner);
  await state().confirmPoint(PointClassification.UNFORCED_ERROR);
}

async function game(winner) {
  for (let i = 0; i < 4; i++) await point(winner);
}

async function recover() {
  const { matchId } = state();
  state().resetMatch();
  assert.equal(await state().recoverActiveMatch(matchId), true);
}

test('recovers advantage cancellation and durable undo in an ordinary game', async () => {
  await start();
  for (const winner of ['PLAYER', 'OPPONENT', 'PLAYER', 'OPPONENT', 'PLAYER', 'OPPONENT', 'PLAYER']) {
    await point(winner);
  }
  await recover();
  assert.equal(state().score.advantage, 'PLAYER');
  await point('OPPONENT');
  await recover();
  assert.equal(state().score.isDeuce, true);
  await state().undoLastPoint();
  assert.equal(state().score.advantage, 'PLAYER');
  assert.equal(rows.points.size, 7);
});

test('5–5 continues, 6–6 is recoverable, and undo removes decision-created game', async () => {
  await start();
  for (let i = 0; i < 5; i++) {
    await game('PLAYER');
    await game('OPPONENT');
  }
  await recover();
  assert.deepEqual([state().score.playerGames, state().score.opponentGames], [5, 5]);
  assert.equal(state().pendingDecision, null);
  await game('PLAYER');
  await game('OPPONENT');
  await recover();
  assert.equal(state().pendingDecision, 'SET_TIEBREAK');
  await state().resolveSetTiebreakDecision(true, 9);
  const tiebreakId = state().currentGameId;
  assert.equal([...rows.sets.values()][0].tiebreak, true);
  await recover();
  assert.equal(state().score.tiebreakTargetPoints, 9);
  await state().undoLastPoint();
  assert.equal(rows.games.has(tiebreakId), false);
  assert.deepEqual([state().score.playerGames, state().score.opponentGames], [6, 5]);
  assert.equal(state().score.opponentPoints, 3);
});

test('failed writes leave game, points and observable state at the previous commit', async () => {
  await start();
  for (let i = 0; i < 3; i++) await point('PLAYER');
  failWriteTo = 'points';
  try {
    await assert.rejects(point('PLAYER'), /Simulated storage failure/);
  } finally {
    failWriteTo = undefined;
  }
  assert.equal(rows.games.size, 1);
  assert.equal(rows.points.size, 3);
  assert.equal(state().score.playerPoints, 3);
  await state().confirmPoint(PointClassification.UNFORCED_ERROR);
  assert.equal(state().score.playerGames, 1);
});

test('a deciding tiebreak retains its chosen rule, server rotation and match status through undo', async () => {
  await start({ format: 'BEST_OF_3', thirdSetFormat: '10-point-match-tiebreak' });
  for (let i = 0; i < 6; i++) await game('PLAYER');
  for (let i = 0; i < 6; i++) await game('OPPONENT');
  await recover();
  assert.equal(state().pendingDecision, 'MATCH_TIEBREAK');
  await state().resolveMatchTiebreakDecision(true);
  const openingServer = state().score.currentServer;
  await point('PLAYER');
  await recover();
  assert.equal(state().score.isMatchTiebreak, true);
  assert.equal(state().score.tiebreakTargetPoints, 10);
  assert.notEqual(state().score.currentServer, openingServer);
  for (let i = 1; i < 10; i++) await point('PLAYER');
  assert.equal(state().phase, 'FINISHED');
  await recover();
  await state().undoLastPoint();
  assert.equal(state().phase, 'PLAYING');
  assert.equal(state().score.playerPoints, 9);
  assert.equal(rows.matches.get(state().matchId).status, 'IN_PROGRESS');
  assert.equal(rows.sets.get(state().currentSetId).tiebreak, true);
});

test('suspension is recovered explicitly and no-ad ends on the deciding point', async () => {
  await start({ scoringFormat: 'no-ad' });
  for (let i = 0; i < 3; i++) {
    await point('PLAYER');
    await point('OPPONENT');
  }
  const { matchId } = state();
  await state().suspendMatch();
  assert.equal(await state().recoverActiveMatch(), false);
  assert.equal(rows.matches.get(matchId).status, 'SUSPENDED');
  assert.equal(await state().recoverActiveMatch(matchId), true);
  assert.equal(state().score.isDeuce, true);
  await point('OPPONENT');
  assert.equal(state().score.opponentGames, 1);
  await state().undoLastPoint();
  assert.equal(state().score.isDeuce, true);
});

test('recovers legacy game totals without granting undo for a point without metadata', async () => {
  await start();
  await game('PLAYER');
  const firstSet = [...rows.sets.values()][0];
  firstSet.playerGames = 0;
  for (const row of rows.points.values()) delete row.undo;
  await recover();
  assert.equal(state().score.playerGames, 1);
  assert.equal(state().canUndo, false);
});

test('duplicate setup is ignored and suspend waits for a pending point', async () => {
  for (const table of tables) rows[table].clear();
  state().resetMatch();
  await Promise.all([state().confirmSetup(defaults), state().confirmSetup(defaults)]);
  assert.equal(rows.matches.size, 1);
  const { matchId } = state();
  state().selectPointWinner('PLAYER');
  const pending = state().confirmPoint(PointClassification.UNFORCED_ERROR);
  const suspend = state().suspendMatch();
  await Promise.all([pending, suspend]);
  assert.equal(await state().recoverActiveMatch(matchId), true);
  assert.equal(state().score.playerPoints, 1);
});

test('forfeit persists a winner and completion reason for reload compatibility', async () => {
  await start();
  await state().finishMatch('PLAYER_FORFEIT');
  const match = rows.matches.get(state().matchId);
  assert.equal(match.status, 'COMPLETED');
  assert.equal(match.completionReason, 'PLAYER_FORFEIT');
  assert.equal(match.winner, 'OPPONENT');
  assert.equal(state().phase, 'FINISHED');
  assert.deepEqual([state().score.playerSets, state().score.opponentSets], [0, 1]);
});

test('full-set deciding format does not open a match-tiebreak decision', async () => {
  await start({ format: 'BEST_OF_3', thirdSetFormat: 'full-set' });
  for (let i = 0; i < 6; i++) await game('PLAYER');
  for (let i = 0; i < 6; i++) await game('OPPONENT');
  await recover();
  assert.equal(state().pendingDecision, null);
  assert.equal(state().score.isMatchTiebreak, false);
});

test('coman tiebreak server rotation remains deterministic after the opening point', async () => {
  await start({
    format: 'BEST_OF_3',
    tiebreakProcedure: 'coman',
  });
  for (let i = 0; i < 5; i++) {
    await game('PLAYER');
    await game('OPPONENT');
  }
  await game('PLAYER');
  await game('OPPONENT');
  await recover();
  await state().resolveSetTiebreakDecision(true, 7);
  const openingServer = state().score.tiebreakFirstServer;
  await point('PLAYER');
  assert.equal(state().score.currentServer, openingServer === 'PLAYER' ? 'OPPONENT' : 'PLAYER');
  await point('OPPONENT');
  await point('PLAYER');
  assert.equal(state().score.currentServer, openingServer);
});
