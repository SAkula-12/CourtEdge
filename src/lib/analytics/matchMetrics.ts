import { summarizeMatchFlags, summarizeMatchNotes } from './notes';
import { resolveMatchOutcome } from './outcome';
import { replayMatchTimeline } from './replay';
import {
  formatAnalyticsPlayerName,
  formatShotTypeLabel,
  normalizeFormat,
  normalizeOpponentName,
  normalizeSurface,
  parseValidTimestampMs,
} from './rules';
import { buildProportion, pct, safeDiv, wilsonInterval95 } from './stats';
import type {
  AnalyticsProfileInput,
  ClassificationCounts,
  MatchAnalytics,
  MatchBundle,
  MomentumMetrics,
  NormalizedShotType,
  PressureMetrics,
  ReplayedGame,
  ServeReturnMetrics,
  ShotBreakdownEntry,
  ShotTypeBreakdown,
  TimelinePointRow,
} from './types';

export interface ComputeMatchOptions {
  playerProfile?: AnalyticsProfileInput | null;
}

export function buildShotTypeBreakdown(
  winners: readonly TimelinePointRow[],
): ShotTypeBreakdown {
  const totalWinners = winners.length;
  const counts = new Map<NormalizedShotType, number>();
  let taggedWinners = 0;

  for (const pt of winners) {
    const shot = pt.normalizedShotType ?? 'UNTAGGED';
    if (shot === 'UNTAGGED') continue;
    taggedWinners++;
    counts.set(shot, (counts.get(shot) ?? 0) + 1);
  }

  const untaggedWinners = totalWinners - taggedWinners;

  const entries: ShotBreakdownEntry[] = [...counts.entries()]
    .map(([shotType, count]) => ({
      shotType,
      label: formatShotTypeLabel(shotType),
      count,
      shareOfTaggedPct: pct(count, taggedWinners),
      ci95: wilsonInterval95(count, taggedWinners),
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  const coverageNote =
    totalWinners > 0 && taggedWinners < totalWinners
      ? `Based on ${taggedWinners}/${totalWinners} tagged winners`
      : null;

  return {
    totalWinners,
    taggedWinners,
    untaggedWinners,
    entries,
    coverageNote,
  };
}

export function computeServeReturnMetrics(
  points: readonly TimelinePointRow[],
  games: readonly ReplayedGame[],
): ServeReturnMetrics {
  let svcPtsWon = 0;
  let svcPtsTotal = 0;
  let retPtsWon = 0;
  let retPtsTotal = 0;
  let svcPtsClassified = 0;
  let retPtsClassified = 0;
  let playerAces = 0;
  let opponentAces = 0;

  for (const pt of points) {
    if (pt.server === 'PLAYER') {
      svcPtsTotal++;
      if (pt.winner === 'PLAYER') svcPtsWon++;
      if (pt.classificationValid) {
        svcPtsClassified++;
        if (pt.normalizedClassification === 'ACE' && pt.winner === 'PLAYER') {
          playerAces++;
        }
      }
    } else {
      retPtsTotal++;
      if (pt.winner === 'PLAYER') retPtsWon++;
      if (pt.classificationValid) {
        retPtsClassified++;
        if (pt.normalizedClassification === 'ACE' && pt.winner === 'OPPONENT') {
          opponentAces++;
        }
      }
    }
  }

  let svcGamesHeld = 0;
  let svcGamesBroken = 0;
  let svcGamesCompleted = 0;
  let retGamesBroken = 0;
  let retGamesHeldAgainst = 0;
  let retGamesCompleted = 0;

  for (const g of games) {
    if (g.isTiebreak || g.isMatchTiebreak || g.winner === null) continue;
    if (g.startingServer === 'PLAYER') {
      svcGamesCompleted++;
      if (g.winner === 'PLAYER') svcGamesHeld++;
      else svcGamesBroken++;
    } else {
      retGamesCompleted++;
      if (g.winner === 'PLAYER') retGamesBroken++;
      else retGamesHeldAgainst++;
    }
  }

  const servicePoints = buildProportion(svcPtsWon, svcPtsTotal, 15);
  const returnPoints = buildProportion(retPtsWon, retPtsTotal, 15);

  const svcLostPct =
    servicePoints.pct !== null ? 100 - servicePoints.pct : null;
  const dominanceRatio =
    returnPoints.pct !== null &&
    svcLostPct !== null &&
    svcLostPct > 0 &&
    svcPtsTotal > 0 &&
    retPtsTotal > 0
      ? safeDiv(returnPoints.pct, svcLostPct)
      : null;

  return {
    servicePoints,
    returnPoints,
    serviceGamesHeld: buildProportion(svcGamesHeld, svcGamesCompleted, 3),
    serviceGamesBroken: buildProportion(svcGamesBroken, svcGamesCompleted, 3),
    returnGamesBroken: buildProportion(retGamesBroken, retGamesCompleted, 3),
    returnGamesHeldAgainst: buildProportion(retGamesHeldAgainst, retGamesCompleted, 3),
    dominanceRatio,
    dominanceRatioGated: points.length >= 30 && dominanceRatio !== null,
    playerAces,
    playerAceRate: buildProportion(playerAces, svcPtsClassified, 15),
    opponentAces,
    opponentAceRateConceded: buildProportion(opponentAces, retPtsClassified, 15),
    svcPtsClassified,
    retPtsClassified,
  };
}

export function computeClassificationCounts(
  points: readonly TimelinePointRow[],
): ClassificationCounts {
  const totalPoints = points.length;
  let classifiedPoints = 0;
  let playerWinners = 0;
  let opponentWinners = 0;
  let playerAces = 0;
  let opponentAces = 0;
  let playerUnforcedErrors = 0;
  let opponentUnforcedErrors = 0;
  let forcedErrorsDrawn = 0;
  let forcedErrorsConceded = 0;
  let playerDoubleFaults = 0;
  let opponentDoubleFaults = 0;

  for (const pt of points) {
    if (!pt.classificationValid) continue;
    classifiedPoints++;

    switch (pt.normalizedClassification) {
      case 'ACE':
        if (pt.server === 'PLAYER' && pt.winner === 'PLAYER') playerAces++;
        else if (pt.server === 'OPPONENT' && pt.winner === 'OPPONENT') opponentAces++;
        break;
      case 'WINNER':
        if (pt.winner === 'PLAYER') playerWinners++;
        else opponentWinners++;
        break;
      case 'OPPONENT_WINNER':
        if (pt.winner === 'OPPONENT') opponentWinners++;
        break;
      case 'UNFORCED_ERROR':
        if (pt.winner === 'OPPONENT') playerUnforcedErrors++;
        else opponentUnforcedErrors++;
        break;
      case 'FORCED_ERROR':
        if (pt.winner === 'PLAYER') forcedErrorsDrawn++;
        else forcedErrorsConceded++;
        break;
      case 'OPPONENT_FORCED_ERROR':
        if (pt.winner === 'PLAYER') forcedErrorsDrawn++;
        else forcedErrorsConceded++;
        break;
      case 'DOUBLE_FAULT':
        if (pt.server === 'PLAYER' && pt.winner === 'OPPONENT') playerDoubleFaults++;
        else if (pt.server === 'OPPONENT' && pt.winner === 'PLAYER') opponentDoubleFaults++;
        break;
      default:
        break;
    }
  }

  const unclassifiedPoints = totalPoints - classifiedPoints;
  const classificationCoveragePct = pct(classifiedPoints, totalPoints);
  const coverageWarning =
    classificationCoveragePct !== null && classificationCoveragePct < 85;
  const partialLog =
    classificationCoveragePct !== null && classificationCoveragePct < 60;

  const winnerToUeRatio = safeDiv(playerWinners + playerAces, playerUnforcedErrors);
  const netAggressionMargin =
    playerWinners + playerAces + forcedErrorsDrawn - playerUnforcedErrors;

  return {
    totalPoints,
    classifiedPoints,
    unclassifiedPoints,
    classificationCoveragePct,
    coverageWarning,
    partialLog,
    playerWinners,
    opponentWinners,
    playerAces,
    opponentAces,
    playerUnforcedErrors,
    opponentUnforcedErrors,
    forcedErrorsDrawn,
    forcedErrorsConceded,
    playerDoubleFaults,
    opponentDoubleFaults,
    hasDoubleFaults: playerDoubleFaults + opponentDoubleFaults > 0,
    winnerToUeRatio,
    netAggressionMargin,
    playerWinnerRate: buildProportion(playerWinners, classifiedPoints, 15),
    opponentWinnerRate: buildProportion(opponentWinners, classifiedPoints, 15),
    playerUeRate: buildProportion(playerUnforcedErrors, classifiedPoints, 15),
    opponentUeRate: buildProportion(opponentUnforcedErrors, classifiedPoints, 15),
    forcedErrorsDrawnRate: buildProportion(forcedErrorsDrawn, classifiedPoints, 15),
    forcedErrorsConcededRate: buildProportion(forcedErrorsConceded, classifiedPoints, 15),
  };
}

export function computePressureMetrics(
  points: readonly TimelinePointRow[],
  games: readonly ReplayedGame[],
): PressureMetrics {
  let bpCreated = 0;
  let bpConverted = 0;
  let bpFaced = 0;
  let bpSaved = 0;
  let spFor = 0;
  let spForWon = 0;
  let spAgainst = 0;
  let spAgainstSaved = 0;
  let mpFor = 0;
  let mpForWon = 0;
  let mpAgainst = 0;
  let mpAgainstSaved = 0;
  let noAdTotal = 0;
  let noAdWon = 0;
  let tbPtsTotal = 0;
  let tbPtsWon = 0;
  let highLevTotal = 0;
  let highLevWon = 0;
  let neutralTotal = 0;
  let neutralWon = 0;

  for (const pt of points) {
    const won = pt.winner === 'PLAYER';
    const pr = pt.pressure;

    if (pr.isBreakPointForPlayer) {
      bpCreated++;
      if (won) bpConverted++;
    }
    if (pr.isBreakPointAgainstPlayer) {
      bpFaced++;
      if (won) bpSaved++;
    }
    if (pr.isPlayerSetPoint) {
      spFor++;
      if (won) spForWon++;
    }
    if (pr.isOpponentSetPoint) {
      spAgainst++;
      if (won) spAgainstSaved++;
    }
    if (pr.isPlayerMatchPoint) {
      mpFor++;
      if (won) mpForWon++;
    }
    if (pr.isOpponentMatchPoint) {
      mpAgainst++;
      if (won) mpAgainstSaved++;
    }
    if (pr.isNoAdDecidingPoint) {
      noAdTotal++;
      if (won) noAdWon++;
    }
    if (pt.isTiebreak || pt.isMatchTiebreak) {
      tbPtsTotal++;
      if (won) tbPtsWon++;
    }
    if (pr.isHighLeverage) {
      highLevTotal++;
      if (won) highLevWon++;
    } else {
      neutralTotal++;
      if (won) neutralWon++;
    }
  }

  let bpHoldGames = 0;
  let bpHoldGamesWon = 0;
  let tbGamesTotal = 0;
  let tbGamesWon = 0;
  let setTbGamesTotal = 0;
  let setTbGamesWon = 0;
  let matchTbGamesTotal = 0;
  let matchTbGamesWon = 0;

  for (const g of games) {
    if (g.winner === null) continue;
    if (g.isTiebreak || g.isMatchTiebreak) {
      tbGamesTotal++;
      if (g.winner === 'PLAYER') tbGamesWon++;
      if (g.isMatchTiebreak) {
        matchTbGamesTotal++;
        if (g.winner === 'PLAYER') matchTbGamesWon++;
      } else {
        setTbGamesTotal++;
        if (g.winner === 'PLAYER') setTbGamesWon++;
      }
      continue;
    }

    if (g.startingServer === 'PLAYER' && g.hadBreakPointAgainstPlayer) {
      bpHoldGames++;
      if (g.winner === 'PLAYER') bpHoldGamesWon++;
    }
  }

  const highLeveragePoints = buildProportion(highLevWon, highLevTotal, 10);
  const neutralPoints = buildProportion(neutralWon, neutralTotal, 10);
  const clutchDeltaEligible = highLevTotal >= 10 && neutralTotal >= 10;
  const clutchDeltaPct =
    clutchDeltaEligible &&
    highLeveragePoints.pct !== null &&
    neutralPoints.pct !== null
      ? highLeveragePoints.pct - neutralPoints.pct
      : null;

  return {
    breakPointsCreated: buildProportion(bpConverted, bpCreated, 4),
    breakPointsFaced: buildProportion(bpSaved, bpFaced, 4),
    gameLevelBreakPointHold: buildProportion(bpHoldGamesWon, bpHoldGames, 3),
    setPointsFor: buildProportion(spForWon, spFor, 4),
    setPointsAgainst: buildProportion(spAgainstSaved, spAgainst, 4),
    matchPointsFor: buildProportion(mpForWon, mpFor, 4),
    matchPointsAgainst: buildProportion(mpAgainstSaved, mpAgainst, 4),
    noAdDecidingPoints: buildProportion(noAdWon, noAdTotal, 4),
    tiebreakPoints: buildProportion(tbPtsWon, tbPtsTotal, 15),
    tiebreaksWon: buildProportion(tbGamesWon, tbGamesTotal, 3),
    setTiebreaksWon: buildProportion(setTbGamesWon, setTbGamesTotal, 3),
    matchTiebreaksWon: buildProportion(matchTbGamesWon, matchTbGamesTotal, 3),
    highLeveragePoints,
    neutralPoints,
    clutchDeltaPct,
    clutchDeltaEligible,
  };
}

export function computeMomentumMetrics(
  points: readonly TimelinePointRow[],
  games: readonly ReplayedGame[],
): MomentumMetrics {
  let maxPointWinStreak = 0;
  let maxPointLossStreak = 0;
  let curPtWin = 0;
  let curPtLoss = 0;

  for (const pt of points) {
    if (pt.winner === 'PLAYER') {
      curPtWin++;
      curPtLoss = 0;
      if (curPtWin > maxPointWinStreak) maxPointWinStreak = curPtWin;
    } else {
      curPtLoss++;
      curPtWin = 0;
      if (curPtLoss > maxPointLossStreak) maxPointLossStreak = curPtLoss;
    }
  }

  let maxGameWinStreak = 0;
  let maxGameLossStreak = 0;
  let curGameWin = 0;
  let curGameLoss = 0;

  let leadEligible = 0;
  let leadConverted = 0;
  let comebackEligible = 0;
  let comebackHeld = 0;
  let consolidationEligible = 0;
  let consolidationHeld = 0;
  let breakBackEligible = 0;
  let breakBackWon = 0;

  const nonMatchTbCompletedGames: ReplayedGame[] = [];

  for (const g of games) {
    if (g.isMatchTiebreak || g.winner === null) continue;
    nonMatchTbCompletedGames.push(g);

    if (g.winner === 'PLAYER') {
      curGameWin++;
      curGameLoss = 0;
      if (curGameWin > maxGameWinStreak) maxGameWinStreak = curGameWin;
    } else {
      curGameLoss++;
      curGameWin = 0;
      if (curGameLoss > maxGameLossStreak) maxGameLossStreak = curGameLoss;
    }

    if (!g.isTiebreak) {
      if (g.playerLedServeOrReturn) {
        leadEligible++;
        if (g.winner === 'PLAYER') leadConverted++;
      }
      if (g.startingServer === 'PLAYER' && g.playerTrailedServing) {
        comebackEligible++;
        if (g.winner === 'PLAYER') comebackHeld++;
      }
    }
  }

  for (let i = 0; i < nonMatchTbCompletedGames.length; i++) {
    const g = nonMatchTbCompletedGames[i];
    if (g.isTiebreak || g.startingServer !== 'OPPONENT' || g.winner !== 'PLAYER') {
      continue;
    }
    const nextGame = nonMatchTbCompletedGames[i + 1];
    if (
      nextGame &&
      nextGame.setNumber === g.setNumber &&
      !nextGame.isTiebreak &&
      nextGame.startingServer === 'PLAYER'
    ) {
      consolidationEligible++;
      if (nextGame.winner === 'PLAYER') consolidationHeld++;
    }
  }

  // A break-back is deliberately counted only when the next persisted game is
  // the expected opposing-service game in the same set. This avoids turning
  // missing games or a new-set first game into a claimed "immediate" response.
  for (let i = 0; i < nonMatchTbCompletedGames.length; i++) {
    const broken = nonMatchTbCompletedGames[i];
    const nextGame = nonMatchTbCompletedGames[i + 1];
    if (
      broken.isTiebreak ||
      broken.startingServer !== 'PLAYER' ||
      broken.winner !== 'OPPONENT' ||
      !nextGame ||
      nextGame.isTiebreak ||
      nextGame.setNumber !== broken.setNumber ||
      nextGame.game.gameNumber !== broken.game.gameNumber + 1 ||
      nextGame.startingServer !== 'OPPONENT'
    ) {
      continue;
    }
    breakBackEligible++;
    if (nextGame.winner === 'PLAYER') breakBackWon++;
  }

  let bounceBackEligible = 0;
  let bounceBackWon = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const trigger = points[i];
    const response = points[i + 1];
    const playerUnforcedError =
      trigger.winner === 'OPPONENT' &&
      trigger.normalizedClassification === 'UNFORCED_ERROR';
    if (!playerUnforcedError) continue;

    const isNextRecordedPoint =
      response.gameId === trigger.gameId
        ? response.pointNumber === trigger.pointNumber + 1
        : trigger.gameEndedAfterPoint &&
          trigger.gameWinner === 'OPPONENT' &&
          response.setNumber === trigger.setNumber &&
          response.gameNumber === trigger.gameNumber + 1;
    if (!isNextRecordedPoint) continue;

    bounceBackEligible++;
    if (response.winner === 'PLAYER') bounceBackWon++;
  }

  return {
    maxPointWinStreak,
    maxPointLossStreak,
    maxGameWinStreak,
    maxGameLossStreak,
    leadConversion: buildProportion(leadConverted, leadEligible, 3),
    comebackHold: buildProportion(comebackHeld, comebackEligible, 3),
    postBreakConsolidation: buildProportion(consolidationHeld, consolidationEligible, 3),
    immediateBreakBack: buildProportion(breakBackWon, breakBackEligible, 3),
    bounceBackAfterPlayerUe: buildProportion(bounceBackWon, bounceBackEligible, 15),
  };
}

export function computeMatchAnalytics(
  bundle: MatchBundle,
  options?: ComputeMatchOptions,
): MatchAnalytics {
  const { match, sets, games, points, notes } = bundle;
  const outcome = resolveMatchOutcome(match, sets, games, points);
  const timeline = replayMatchTimeline(match, sets, games, points);
  if (bundle.rejectedRecords) {
    timeline.integrity.anomalies += bundle.rejectedRecords;
    timeline.integrity.warnings.push(
      `Excluded ${bundle.rejectedRecords} malformed stored record(s).`,
    );
  }
  const flagSummary = summarizeMatchFlags(timeline.points);
  const noteSummary = summarizeMatchNotes(match.id, timeline, notes);

  const serveReturn = computeServeReturnMetrics(timeline.points, timeline.games);
  const classifications = computeClassificationCounts(timeline.points);

  const playerWinnerPoints = timeline.points.filter(
    (pt) => pt.winner === 'PLAYER' && pt.normalizedClassification === 'WINNER',
  );
  const opponentWinnerPoints = timeline.points.filter(
    (pt) =>
      pt.winner === 'OPPONENT' &&
      (pt.normalizedClassification === 'WINNER' ||
        pt.normalizedClassification === 'OPPONENT_WINNER'),
  );

  const playerShotBreakdown = buildShotTypeBreakdown(playerWinnerPoints);
  const opponentShotBreakdown = buildShotTypeBreakdown(opponentWinnerPoints);
  const pressure = computePressureMetrics(timeline.points, timeline.games);
  const momentum = computeMomentumMetrics(timeline.points, timeline.games);

  const pointsWon = timeline.points.filter((pt) => pt.winner === 'PLAYER').length;
  const totalPoints = timeline.points.length;
  const pointsLost = totalPoints - pointsWon;

  const opp = normalizeOpponentName(match.opponentName);

  return {
    match,
    displayPlayerName: formatAnalyticsPlayerName(
      match.playerName,
      options?.playerProfile,
    ),
    normalizedOpponent: opp.label,
    opponentKey: opp.key,
    normalizedSurface: normalizeSurface(match.surface),
    normalizedFormat: normalizeFormat(match.format),
    parsedDateMs: parseValidTimestampMs(match.date),
    outcome,
    timeline,
    pointsWon,
    pointsLost,
    totalPoints,
    totalPointsWon: buildProportion(pointsWon, totalPoints, 15),
    serveReturn,
    classifications,
    playerShotBreakdown,
    opponentShotBreakdown,
    pressure,
    momentum,
    flags: flagSummary,
    notes: noteSummary,
    integrity: timeline.integrity,
  };
}
