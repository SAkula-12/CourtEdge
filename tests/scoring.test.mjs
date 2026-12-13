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
const txLog = [];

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
      if (name === failWriteTo) throw new Error('Simulated storage failure');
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
db.transaction = async (mode, txTables, perform) => {
  txLog.push({ mode, tables: txTables });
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
const { isCloudSnapshot, projectSnapshot } = await import('../src/lib/account-cache/graph.ts');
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
  txLog.length = 0;
  state().setRole('PRIMARY');
  state().resetMatch();
  await state().confirmSetup({ ...defaults, ...overrides });
}

async function flushMicrotasks() {
  await new Promise((resolve) => setTimeout(resolve, 0));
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

test('undoing the winning point of a 7-point set tiebreak preserves DBSet.tiebreak = true', async () => {
  await start({ format: 'BEST_OF_1' });
  for (let i = 0; i < 6; i++) {
    await game('PLAYER');
    await game('OPPONENT');
  }
  assert.equal(state().pendingDecision, 'SET_TIEBREAK');
  await state().resolveSetTiebreakDecision(true, 7);
  const setId = state().currentSetId;
  assert.equal(rows.sets.get(setId).tiebreak, true);

  for (let i = 0; i < 6; i++) await point('PLAYER');
  await point('OPPONENT');
  for (let i = 0; i < 1; i++) await point('PLAYER'); // 7-1 wins set tiebreak & match
  assert.equal(state().phase, 'FINISHED');
  assert.equal(rows.sets.get(setId).tiebreak, true);
  assert.equal(rows.sets.get(setId).winner, 'PLAYER');

  await recover();
  await state().undoLastPoint();

  assert.equal(state().phase, 'PLAYING');
  assert.equal(state().score.isTiebreak, true);
  assert.deepEqual([state().score.playerPoints, state().score.opponentPoints], [6, 1]);
  assert.deepEqual([state().score.playerGames, state().score.opponentGames], [6, 6]);
  assert.equal(rows.sets.get(setId).tiebreak, true);
  assert.equal(rows.sets.get(setId).winner, undefined);
  assert.deepEqual([rows.sets.get(setId).playerGames, rows.sets.get(setId).opponentGames], [6, 6]);

  await recover();
  assert.equal(state().score.isTiebreak, true);
  assert.equal(rows.sets.get(setId).tiebreak, true);
});

test('decision-boundary undo after resolveSetTiebreakDecision restores persisted DBSet games and tiebreak flag', async () => {
  for (const playTiebreak of [true, false]) {
    await start({ format: 'BEST_OF_1' });
    for (let i = 0; i < 5; i++) {
      await game('PLAYER');
      await game('OPPONENT');
    }
    await game('PLAYER'); // 6-5
    await game('OPPONENT'); // 6-6 -> SET_TIEBREAK
    const setId = state().currentSetId;
    assert.equal(state().pendingDecision, 'SET_TIEBREAK');
    assert.deepEqual([rows.sets.get(setId).playerGames, rows.sets.get(setId).opponentGames], [6, 6]);

    await state().resolveSetTiebreakDecision(playTiebreak, 7);
    const createdGameId = state().currentGameId;
    await recover();
    await state().undoLastPoint();

    assert.equal(rows.games.has(createdGameId), false);
    const persistedSet = rows.sets.get(setId);
    assert.equal(persistedSet.playerGames, 6);
    assert.equal(persistedSet.opponentGames, 5);
    assert.equal(persistedSet.tiebreak, false);
    assert.equal(persistedSet.winner, undefined);
    assert.deepEqual([state().score.playerGames, state().score.opponentGames], [6, 5]);
    assert.equal(state().score.opponentPoints, 3);
    assert.equal(state().pendingDecision, null);

    await recover();
    assert.deepEqual([state().score.playerGames, state().score.opponentGames], [6, 5]);
    assert.equal(state().score.isTiebreak, false);
  }
});

test('natural match completion persists winner and completionReason and undo clears them cleanly', async () => {
  await start({ format: 'BEST_OF_3', thirdSetFormat: 'full-set' });
  for (let i = 0; i < 6; i++) await game('PLAYER'); // Set 1: 1-0
  for (let i = 0; i < 6; i++) await game('OPPONENT'); // Set 2: 1-1
  for (let i = 0; i < 6; i++) await game('PLAYER'); // Set 3: 2-1

  const matchId = state().matchId;
  assert.equal(state().phase, 'FINISHED');
  assert.deepEqual([state().score.playerSets, state().score.opponentSets], [2, 1]);
  assert.equal(rows.matches.get(matchId).status, 'COMPLETED');
  assert.equal(rows.matches.get(matchId).winner, 'PLAYER');
  assert.equal(rows.matches.get(matchId).completionReason, 'COMPLETED');

  // Reload recovery preserves 2-1 scoreline and natural completion metadata.
  await recover();
  assert.equal(state().phase, 'FINISHED');
  assert.deepEqual([state().score.playerSets, state().score.opponentSets], [2, 1]);

  await state().undoLastPoint();
  assert.equal(state().phase, 'PLAYING');
  assert.deepEqual([state().score.playerSets, state().score.opponentSets], [1, 1]);
  const revertedMatch = rows.matches.get(matchId);
  assert.equal(revertedMatch.status, 'IN_PROGRESS');
  assert.equal(revertedMatch.winner, undefined);
  assert.equal(revertedMatch.completionReason, undefined);

  // Opponent natural win also persists OPPONENT winner and clears cleanly on undo.
  await start({ format: 'BEST_OF_1' });
  for (let i = 0; i < 6; i++) await game('OPPONENT');
  const oppMatchId = state().matchId;
  assert.equal(rows.matches.get(oppMatchId).winner, 'OPPONENT');
  assert.equal(rows.matches.get(oppMatchId).completionReason, 'COMPLETED');
  await state().undoLastPoint();
  assert.equal(rows.matches.get(oppMatchId).status, 'IN_PROGRESS');
  assert.equal(rows.matches.get(oppMatchId).winner, undefined);
  assert.equal(rows.matches.get(oppMatchId).completionReason, undefined);
});

test('finishMatch forfeit clears undo stack and blocks post-forfeit undo directly and after recovery', async () => {
  await start({ format: 'BEST_OF_3' });
  await point('PLAYER');
  await point('OPPONENT');
  assert.equal(state().canUndo, true);
  assert.equal(state().undoStack.length, 2);

  const matchId = state().matchId;
  await state().finishMatch('PLAYER_FORFEIT');
  assert.equal(state().phase, 'FINISHED');
  assert.equal(state().canUndo, false);
  assert.equal(state().undoStack.length, 0);

  await state().undoLastPoint();
  assert.equal(state().phase, 'FINISHED');
  assert.equal(rows.matches.get(matchId).status, 'COMPLETED');
  assert.equal(rows.matches.get(matchId).completionReason, 'PLAYER_FORFEIT');
  assert.equal(rows.matches.get(matchId).winner, 'OPPONENT');

  await recover();
  assert.equal(state().phase, 'FINISHED');
  assert.equal(state().canUndo, false);
  assert.equal(state().undoStack.length, 0);
  await state().undoLastPoint();
  assert.equal(state().phase, 'FINISHED');
  assert.equal(rows.matches.get(matchId).status, 'COMPLETED');
  assert.equal(rows.matches.get(matchId).completionReason, 'PLAYER_FORFEIT');
});

test('non-PRIMARY roles are blocked across all write and mutation actions', async () => {
  try {
    for (const role of ['CO_SCORER', 'OBSERVER', 'SPECTATOR']) {
      for (const table of tables) rows[table].clear();
      state().setRole('PRIMARY');
      state().resetMatch();
      state().setRole(role);

      await state().confirmSetup(defaults);
      assert.equal(rows.matches.size, 0);
      assert.equal(state().matchId, null);

      await start({ format: 'BEST_OF_3', thirdSetFormat: '10-point-match-tiebreak' });
      const matchId = state().matchId;
      const gameId = state().currentGameId;
      state().setRole(role);

      state().selectPointWinner('PLAYER');
      assert.equal(state().phase, 'PLAYING');
      assert.equal(state().pendingPointWinner, null);

      state().switchServer();
      await flushMicrotasks();
      assert.equal(state().score.currentServer, 'PLAYER');
      assert.equal(rows.games.get(gameId).server, 'PLAYER');

      await state().saveGameNote('Unauthorized game note');
      await state().saveMatchNote('Unauthorized match note');
      assert.equal(rows.notes.size, 0);

      await state().finishMatch('PLAYER_FORFEIT');
      assert.equal(state().phase, 'PLAYING');
      assert.equal(rows.matches.get(matchId).status, 'IN_PROGRESS');

      await state().suspendMatch();
      assert.equal(state().phase, 'PLAYING');
      assert.equal(state().matchId, matchId);
      assert.equal(rows.matches.get(matchId).status, 'IN_PROGRESS');

      state().resetMatch();
      assert.equal(state().phase, 'PLAYING');
      assert.equal(state().matchId, matchId);

      // Decision-boundary guards at SET_TIEBREAK
      state().setRole('PRIMARY');
      for (let i = 0; i < 6; i++) {
        await game('PLAYER');
        await game('OPPONENT');
      }
      assert.equal(state().pendingDecision, 'SET_TIEBREAK');
      const gamesBeforeSetTb = rows.games.size;
      state().setRole(role);
      await state().resolveSetTiebreakDecision(true, 7);
      assert.equal(state().pendingDecision, 'SET_TIEBREAK');
      assert.equal(rows.games.size, gamesBeforeSetTb);

      // Resolve as PRIMARY and play to 1-1 sets for MATCH_TIEBREAK guard
      state().setRole('PRIMARY');
      await state().resolveSetTiebreakDecision(true, 7);
      for (let i = 0; i < 7; i++) await point('PLAYER'); // 1-0 sets
      for (let i = 0; i < 6; i++) await game('OPPONENT'); // 1-1 sets -> MATCH_TIEBREAK
      assert.equal(state().pendingDecision, 'MATCH_TIEBREAK');
      const setsBeforeMatchTb = rows.sets.size;
      const gamesBeforeMatchTb = rows.games.size;
      state().setRole(role);
      await state().resolveMatchTiebreakDecision(true, 10);
      assert.equal(state().pendingDecision, 'MATCH_TIEBREAK');
      assert.equal(rows.sets.size, setsBeforeMatchTb);
      assert.equal(rows.games.size, gamesBeforeMatchTb);
    }
  } finally {
    state().setRole('PRIMARY');
  }
});

test('notes serialize with undoLastPoint and switchServer/suspendMatch execute transactionally', async () => {
  await start();
  await game('PLAYER'); // Creates game 2
  const game2Id = state().currentGameId;
  assert.equal(rows.games.size, 2);

  txLog.length = 0;
  // Concurrent undoLastPoint + saveGameNote: saveGameNote waits for undo, saving against restored game 1.
  await Promise.all([
    state().undoLastPoint(),
    state().saveGameNote('Post-undo note'),
  ]);
  assert.equal(rows.games.has(game2Id), false);
  assert.equal(rows.notes.size, 1);
  const savedGameNote = [...rows.notes.values()][0];
  assert.equal(savedGameNote.scopeRefId, state().currentGameId);
  assert.equal(rows.games.has(savedGameNote.scopeRefId), true);
  assert.equal(
    txLog.some((tx) => tx.mode === 'rw' && tx.tables.includes(db.notes)),
    true,
  );

  // Concurrent saveMatchNote + undoLastPoint never leaves orphaned writes or errors.
  txLog.length = 0;
  await Promise.all([
    state().saveMatchNote('Match note'),
    state().undoLastPoint(),
  ]);
  assert.equal(
    [...rows.notes.values()].some((n) => n.scope === 'MATCH' && n.text === 'Match note'),
    true,
  );
  assert.equal(
    txLog.some((tx) => tx.mode === 'rw' && tx.tables.includes(db.notes)),
    true,
  );

  // Note failure rolls back and sets writeError.
  const notesCountBeforeFail = rows.notes.size;
  failWriteTo = 'notes';
  try {
    await assert.rejects(state().saveGameNote('Should fail'), /Simulated storage failure/);
  } finally {
    failWriteTo = undefined;
  }
  assert.equal(rows.notes.size, notesCountBeforeFail);
  assert.ok(state().writeError);

  // switchServer runs in db.transaction('rw', [db.games], ...) and rolls back on DB failure.
  txLog.length = 0;
  const serverBefore = state().score.currentServer;
  failWriteTo = 'games';
  try {
    state().switchServer();
    await flushMicrotasks();
  } finally {
    failWriteTo = undefined;
  }
  assert.equal(state().score.currentServer, serverBefore);
  assert.ok(state().writeError);
  assert.equal(
    txLog.some((tx) => tx.mode === 'rw' && tx.tables.includes(db.games)),
    true,
  );

  txLog.length = 0;
  state().switchServer();
  await flushMicrotasks();
  assert.notEqual(state().score.currentServer, serverBefore);
  assert.equal(rows.games.get(state().currentGameId).server, state().score.currentServer);

  // suspendMatch runs in db.transaction('rw', [db.matches], ...) and rolls back on DB failure.
  txLog.length = 0;
  const matchId = state().matchId;
  failWriteTo = 'matches';
  try {
    await assert.rejects(state().suspendMatch(), /Simulated storage failure/);
  } finally {
    failWriteTo = undefined;
  }
  assert.equal(state().matchId, matchId);
  assert.equal(state().phase, 'PLAYING');
  assert.equal(rows.matches.get(matchId).status, 'IN_PROGRESS');
  assert.ok(state().writeError);
  assert.equal(
    txLog.some((tx) => tx.mode === 'rw' && tx.tables.includes(db.matches)),
    true,
  );

  await state().suspendMatch();
  assert.equal(state().phase, 'IDLE');
  assert.equal(rows.matches.get(matchId).status, 'SUSPENDED');
});

function buildSnapshot(matchId) {
  return projectSnapshot(
    rows.matches.get(matchId),
    [...rows.sets.values()].filter((row) => row.matchId === matchId),
    [...rows.games.values()].filter((row) => row.matchId === matchId),
    [...rows.points.values()].filter((row) => row.matchId === matchId),
    [...rows.notes.values()].filter((row) => row.matchId === matchId),
  );
}

test('whitespace-only, control-char, and oversized point/game/match notes sanitize cleanly for cloud sync', async () => {
  await start();
  const matchId = state().matchId;

  // Whitespace-only note stores undefined (never "   ")
  state().setPointNote('   \n\t  ');
  await point('PLAYER');
  const firstPoint = [...rows.points.values()][0];
  assert.equal(firstPoint.note, undefined);
  assert.equal(isCloudSnapshot(buildSnapshot(matchId), matchId), true);

  // Control characters only -> undefined; whitespace-only shotType -> undefined
  state().setPointNote('  \u0000\u0007  ');
  state().selectPointWinner('PLAYER');
  await state().confirmPoint(PointClassification.WINNER, '   ');
  const secondPoint = [...rows.points.values()].find((p) => p.pointNumber === 2);
  assert.equal(secondPoint.note, undefined);
  assert.equal(secondPoint.shotType, undefined);
  assert.equal(isCloudSnapshot(buildSnapshot(matchId), matchId), true);

  // Oversized note is trimmed and capped at 4000 chars; oversized shotType capped at 64 chars
  state().setPointNote(`  ${'a'.repeat(4001)}  `);
  state().selectPointWinner('OPPONENT');
  await state().confirmPoint(PointClassification.OPPONENT_WINNER, `  ${'s'.repeat(90)}  `);
  const thirdPoint = [...rows.points.values()].find((p) => p.pointNumber === 3);
  assert.equal(thirdPoint.note, 'a'.repeat(4000));
  assert.equal(thirdPoint.shotType, 's'.repeat(64));
  assert.equal(isCloudSnapshot(buildSnapshot(matchId), matchId), true);

  // Embedded control char is stripped; game/match notes cap at 4000 chars
  state().setPointNote('  Clean\u0000 serve\u001b  ');
  await point('PLAYER');
  const fourthPoint = [...rows.points.values()].find((p) => p.pointNumber === 4);
  assert.equal(fourthPoint.note, 'Clean serve');

  await state().saveGameNote('   \u0000   ');
  assert.equal(rows.notes.size, 0);
  await state().saveGameNote(`  ${'g'.repeat(4001)}  `);
  await state().saveMatchNote(`  ${'m'.repeat(4001)}  `);
  assert.equal(rows.notes.size, 2);
  for (const saved of rows.notes.values()) {
    assert.equal(saved.text.length, 4000);
  }
  assert.equal(isCloudSnapshot(buildSnapshot(matchId), matchId), true);
});

test('confirmSetup trims, caps, falls back on whitespace, and clamps targetGames and tiebreakTargetPoints', async () => {
  // Whitespace-only strings fall back safely and targetGames < 1 clamps to 1
  await start({
    playerName: '   \t ',
    opponentName: '  \u0000 ',
    format: '   ',
    surface: '   ',
    targetGames: 0,
    tiebreakTargetPoints: -5,
  });
  let matchId = state().matchId;
  let match = rows.matches.get(matchId);
  assert.equal(match.playerName, 'Player');
  assert.equal(match.opponentName, 'Opponent');
  assert.equal(match.format, '');
  assert.equal(match.surface, '');
  assert.equal(match.targetGames, 1);
  assert.equal(state().targetGames, 1);
  assert.equal(state().setup.playerName, 'Player');
  assert.equal(state().setup.opponentName, 'Opponent');
  assert.equal(state().setup.tiebreakTargetPoints, 1);
  assert.equal(isCloudSnapshot(buildSnapshot(matchId), matchId), true);

  // Oversized strings trim and cap to <= 64 without splitting surrogate pairs; oversized counts clamp to 10000
  const emojiBoundary = `${'p'.repeat(63)}🎾`;
  await start({
    playerName: `  ${emojiBoundary}  `,
    opponentName: `  ${'o'.repeat(90)}  `,
    format: `  ${'f'.repeat(80)}  `,
    surface: `  ${'c'.repeat(80)}  `,
    targetGames: 99999,
    tiebreakTargetPoints: 25000,
  });
  matchId = state().matchId;
  match = rows.matches.get(matchId);
  assert.equal(match.playerName, 'p'.repeat(63));
  assert.equal(match.opponentName, 'o'.repeat(64));
  assert.equal(match.format, 'f'.repeat(64));
  assert.equal(match.surface, 'c'.repeat(64));
  assert.equal(match.targetGames, 10000);
  assert.equal(state().setup.tiebreakTargetPoints, 10000);
  assert.equal(isCloudSnapshot(buildSnapshot(matchId), matchId), true);

  // Custom format parsed game count > 10000 also clamps to 10000
  await start({
    format: '99999-game pro set',
    surface: '  Clay\u0000  ',
    targetGames: undefined,
  });
  matchId = state().matchId;
  match = rows.matches.get(matchId);
  assert.equal(match.targetGames, 10000);
  assert.equal(match.surface, 'Clay');
  assert.equal(isCloudSnapshot(buildSnapshot(matchId), matchId), true);

  // Non-finite targetGames falls back cleanly to parsed format games; non-finite tiebreakTargetPoints falls back to 7
  await start({
    format: 'BEST_OF_1',
    targetGames: Number.NaN,
    tiebreakTargetPoints: Number.POSITIVE_INFINITY,
  });
  matchId = state().matchId;
  assert.equal(rows.matches.get(matchId).targetGames, 6);
  assert.equal(state().setup.tiebreakTargetPoints, 7);
});

test('resolveSetTiebreakDecision and resolveMatchTiebreakDecision clamp targetPoints to integer 1..10000', async () => {
  // Set tiebreak inherits clamped tiebreakTargetPoints from confirmSetup when omitted
  await start({ format: 'BEST_OF_1', targetGames: 1, tiebreakTargetPoints: 99999 });
  await game('PLAYER');
  await game('OPPONENT');
  assert.equal(state().pendingDecision, 'SET_TIEBREAK');
  await state().resolveSetTiebreakDecision(true);
  assert.equal(rows.games.get(state().currentGameId).tiebreakTargetPoints, 10000);
  assert.equal(state().score.tiebreakTargetPoints, 10000);
  assert.equal(isCloudSnapshot(buildSnapshot(state().matchId), state().matchId), true);

  // Set tiebreak clamping: low, high, fractional, and NaN
  for (const [input, expected] of [
    [0, 1],
    [-12, 1],
    [99999, 10000],
    [7.9, 7],
    [Number.NaN, 7],
  ]) {
    await start({ format: 'BEST_OF_1', targetGames: 1 });
    await game('PLAYER');
    await game('OPPONENT');
    assert.equal(state().pendingDecision, 'SET_TIEBREAK');
    await state().resolveSetTiebreakDecision(true, input);
    const matchId = state().matchId;
    const tbGame = rows.games.get(state().currentGameId);
    assert.equal(tbGame.tiebreakTargetPoints, expected);
    assert.equal(state().score.tiebreakTargetPoints, expected);
    assert.equal(isCloudSnapshot(buildSnapshot(matchId), matchId), true);

    await recover();
    assert.equal(state().score.tiebreakTargetPoints, expected);
  }

  // Clamped targetPoints = 1 still enforces win-by-2 in tiebreaks (1-0 continues, 2-0 wins)
  await start({ format: 'BEST_OF_1', targetGames: 1 });
  await game('PLAYER');
  await game('OPPONENT');
  await state().resolveSetTiebreakDecision(true, 0);
  await point('PLAYER');
  assert.equal(state().phase, 'PLAYING');
  await point('PLAYER');
  assert.equal(state().phase, 'FINISHED');
  assert.equal(isCloudSnapshot(buildSnapshot(state().matchId), state().matchId), true);

  // Match tiebreak clamping: low, high, fractional, and NaN
  for (const [input, expected] of [
    [0, 1],
    [-4, 1],
    [50000, 10000],
    [11.8, 11],
    [Number.NaN, 10],
  ]) {
    await start({ format: 'BEST_OF_3', thirdSetFormat: '10-point-match-tiebreak', targetGames: 2 });
    await game('PLAYER');
    await game('PLAYER'); // 2-0 wins set 1 (1-0 sets)
    await game('OPPONENT');
    await game('OPPONENT'); // 0-2 wins set 2 (1-1 sets -> MATCH_TIEBREAK)
    assert.equal(state().pendingDecision, 'MATCH_TIEBREAK');
    await state().resolveMatchTiebreakDecision(true, input);
    const matchId = state().matchId;
    const mtbGame = rows.games.get(state().currentGameId);
    assert.equal(mtbGame.tiebreakTargetPoints, expected);
    assert.equal(state().score.tiebreakTargetPoints, expected);
    assert.equal(isCloudSnapshot(buildSnapshot(matchId), matchId), true);

    await recover();
    assert.equal(state().score.tiebreakTargetPoints, expected);

    await state().undoLastPoint();
    assert.equal(rows.games.has(mtbGame.id), false);
    assert.equal(state().pendingDecision, null);
  }
});
