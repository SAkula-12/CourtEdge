import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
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

const { computeCareerAnalytics, computeMatchAnalytics } = await import('../src/lib/analytics/index.ts');
const {
  DRILL_LIBRARY,
  generateClutchInsight,
  generateMomentumInsight,
  generateOverallMatchSummary,
  generateOverallPlayerSummary,
  generateShotProfileInsight,
  generateSingleMatchCoachView,
  generateTrainingPlan,
  generateTrajectoryInsight,
} = await import('../src/lib/ai/coachEngine.ts');
hooks.deregister();

function makePoint({
  id,
  gameId,
  pointNumber,
  server,
  winner,
  classification = 'WINNER',
  shotType = 'FOREHAND',
  isCritical = 0,
}) {
  return {
    id,
    gameId,
    matchId: 'm1',
    pointNumber,
    server,
    winner,
    classification,
    shotType,
    isCritical,
    timestamp: `2026-12-01T10:${String(pointNumber).padStart(2, '0')}:00.000Z`,
  };
}

function makeBundle({ matchId = 'm1', date = '2026-12-01T10:00:00.000Z', surface = 'Hard', pointsSpec }) {
  const match = {
    id: matchId,
    playerName: 'Alex Tester',
    opponentName: 'Sam Rival',
    date,
    surface,
    format: 'BEST_OF_3',
    status: 'COMPLETED',
    winner: 'PLAYER',
    firstServer: 'PLAYER',
    synced: 0,
    scoringFormat: 'ad',
    thirdSetFormat: 'full-set',
    tiebreakProcedure: 'standard',
    targetGames: 6,
  };
  const sets = [
    { id: `${matchId}-s1`, matchId, setNumber: 1, playerGames: 6, opponentGames: 4, tiebreak: false, winner: 'PLAYER' },
  ];
  const games = [];
  const points = [];
  let pNum = 1;
  pointsSpec.forEach((gSpec, gIdx) => {
    const gameId = `${matchId}-g${gIdx + 1}`;
    games.push({
      id: gameId,
      setId: `${matchId}-s1`,
      matchId,
      gameNumber: gIdx + 1,
      server: gSpec.server,
      winner: gSpec.winner,
      isTiebreak: false,
    });
    gSpec.points.forEach((pt) => {
      points.push({
        ...makePoint({
          id: `${gameId}-p${pNum}`,
          gameId,
          pointNumber: pNum,
          server: gSpec.server,
          winner: pt.winner,
          classification: pt.classification,
          shotType: pt.shotType,
          isCritical: pt.isCritical ?? 0,
        }),
        matchId,
      });
      pNum++;
    });
  });
  return { match, sets, games, points, notes: [] };
}

test('empty career handles 0 matches gracefully across trajectory and training plan', () => {
  const emptyCareer = computeCareerAnalytics([]);
  const traj = generateTrajectoryInsight(emptyCareer);
  assert.equal(traj.chartType, 'trajectory');
  assert.equal(traj.severity, 'watch');
  assert.ok(traj.evidence[0].includes('0 recorded matches'));

  const plan = generateTrainingPlan(emptyCareer);
  assert.equal(plan.priorities.length, 1);
  assert.ok(plan.sampleNote?.includes('0 completed matches'));
  assert.equal(plan.drillLibrary.length, DRILL_LIBRARY.length);
  assert.equal(generateMomentumInsight(null).id, 'momentum-low-sample');
  assert.equal(generateClutchInsight(null).id, 'clutch-low-sample');
  assert.equal(generateShotProfileInsight(null).id, 'shot-low-sample');
  assert.equal(generateOverallPlayerSummary(emptyCareer, emptyCareer).id, 'overall-player-empty');
  assert.equal(generateOverallMatchSummary(null).id, 'overall-match-low-sample');
});

test('single-match low-sample (<15 points) triggers honest sample-size notes', () => {
  const bundle = makeBundle({
    pointsSpec: [
      {
        server: 'PLAYER',
        winner: 'PLAYER',
        points: [
          { winner: 'PLAYER', classification: 'ACE', shotType: 'SERVE' },
          { winner: 'PLAYER', classification: 'WINNER', shotType: 'FOREHAND' },
          { winner: 'PLAYER', classification: 'WINNER', shotType: 'FOREHAND' },
          { winner: 'PLAYER', classification: 'WINNER', shotType: 'FOREHAND' },
        ],
      },
    ],
  });
  const career = computeCareerAnalytics([bundle]);
  const match = computeMatchAnalytics(bundle);

  assert.equal(generateTrajectoryInsight(career).id, 'trajectory-low-sample');
  assert.equal(generateMomentumInsight(match).id, 'momentum-low-sample');
  assert.equal(generateClutchInsight(match).id, 'clutch-low-sample');
  assert.equal(generateShotProfileInsight(match).id, 'shot-low-sample');
});

test('positive clutch and strong shot profile produce strength insights', () => {
  // Build 10+ high-leverage points won and 10+ neutral points with lower win %, plus positive net margin
  const games = [];
  // 4 service games won from 0-40 (3 break points saved per game = 12 high-leverage pts won)
  for (let i = 0; i < 4; i++) {
    games.push({
      server: 'PLAYER',
      winner: 'PLAYER',
      points: [
        { winner: 'OPPONENT', classification: 'OPPONENT_WINNER' },
        { winner: 'OPPONENT', classification: 'OPPONENT_WINNER' },
        { winner: 'OPPONENT', classification: 'OPPONENT_WINNER' },
        // 0-40 -> 3 break points saved/created -> PLAYER wins 5 straight!
        { winner: 'PLAYER', classification: 'WINNER', shotType: 'FOREHAND', isCritical: 1 },
        { winner: 'PLAYER', classification: 'WINNER', shotType: 'FOREHAND', isCritical: 1 },
        { winner: 'PLAYER', classification: 'WINNER', shotType: 'VOLLEY', isCritical: 1 },
        { winner: 'PLAYER', classification: 'WINNER', shotType: 'FOREHAND', isCritical: 1 },
        { winner: 'PLAYER', classification: 'WINNER', shotType: 'FOREHAND', isCritical: 1 },
      ],
    });
  }
  const bundle = makeBundle({ pointsSpec: games });
  const match = computeMatchAnalytics(bundle);

  const clutch = generateClutchInsight(match);
  assert.equal(clutch.chartType, 'clutch');
  assert.equal(clutch.severity, 'strength');
  assert.ok(clutch.evidence.some((e) => e.includes('Clutch delta: +')));

  const shot = generateShotProfileInsight(match);
  assert.equal(shot.severity, 'strength');
  assert.ok(shot.evidence.some((e) => e.includes('Forehand')));
});

test('negative clutch with critical UEs and high leakage produce priority insights and training plan', () => {
  // Build 4 games where PLAYER loses all break points via UNFORCED_ERROR
  const games = [];
  for (let i = 0; i < 4; i++) {
    games.push({
      server: 'PLAYER',
      winner: 'OPPONENT',
      points: [
        { winner: 'PLAYER', classification: 'WINNER', shotType: 'FOREHAND' },
        { winner: 'PLAYER', classification: 'WINNER', shotType: 'FOREHAND' },
        { winner: 'OPPONENT', classification: 'UNFORCED_ERROR' },
        { winner: 'OPPONENT', classification: 'UNFORCED_ERROR' },
        { winner: 'OPPONENT', classification: 'UNFORCED_ERROR' },
        // 30-40 break point against -> PLAYER UE
        { winner: 'OPPONENT', classification: 'UNFORCED_ERROR', isCritical: 1 },
      ],
    });
  }
  const b1 = makeBundle({ matchId: 'm1', date: '2026-12-01T10:00:00.000Z', surface: 'Hard', pointsSpec: games });
  const b2 = makeBundle({ matchId: 'm2', date: '2026-12-02T10:00:00.000Z', surface: 'Clay', pointsSpec: games });
  const match = computeMatchAnalytics(b2);
  const career = computeCareerAnalytics([b1, b2]);

  const clutch = generateClutchInsight(match);
  assert.equal(clutch.severity, 'priority');

  const shot = generateShotProfileInsight(match);
  assert.equal(shot.severity, 'priority');
  assert.ok(shot.headline.includes('Errors gifted'));

  const momentum = generateMomentumInsight(match);
  assert.equal(momentum.chartType, 'momentum');

  const plan = generateTrainingPlan(career);
  assert.equal(plan.priorities.length, 3);
  assert.equal(plan.priorities[0].severity, 'priority');

  const overallPlayer = generateOverallPlayerSummary(career, career);
  assert.equal(overallPlayer.chartType, 'overallPlayer');
  assert.equal(overallPlayer.severity, 'priority');
  assert.ok(overallPlayer.evidence.some((e) => e.includes('Biggest strength:')));
  assert.ok(overallPlayer.evidence.some((e) => e.includes('#1 bottleneck:')));
  assert.ok(overallPlayer.tacticalCue.includes('/learn'));

  const overallMatch = generateOverallMatchSummary(match);
  assert.equal(overallMatch.chartType, 'overallMatch');
  assert.equal(overallMatch.severity, 'priority');
  assert.equal(overallMatch.evidence.length, 3);

  const singleView = generateSingleMatchCoachView(match);
  assert.equal(singleView.overall.chartType, 'overallMatch');
  assert.equal(singleView.priorities.length, 3);
  assert.ok(singleView.priorities.every((p) => p.chartType !== 'trajectory'));
  assert.equal(singleView.sampleNote, null);
});
