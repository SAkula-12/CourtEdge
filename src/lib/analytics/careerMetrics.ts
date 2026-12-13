import {
  buildShotTypeBreakdown,
  computeMatchAnalytics,
  computePressureMetrics,
  computeServeReturnMetrics,
} from './matchMetrics';
import type { ComputeMatchOptions } from './matchMetrics';
import { mergeFlagSummaries } from './notes';
import {
  formatAnalyticsPlayerName,
  formatFormatLabel,
  formatSurfaceLabel,
  normalizeFormat,
  normalizeMatchStatus,
  normalizeOpponentName,
  normalizePlayerCohortKey,
  normalizeSurface,
  parseValidTimestampMs,
} from './rules';
import { buildProportion, pct, safeDiv, twoProportionZTest } from './stats';
import type {
  AnalyticsFilter,
  AnalyticsProfileInput,
  CareerAnalytics,
  ClassificationCounts,
  DataIntegrityReport,
  MatchAnalytics,
  MatchBundle,
  MatchTrendPoint,
  PlayerCohort,
  RecentVsPriorTrends,
  ReplayedGame,
  SplitBucket,
  TimelinePointRow,
  TrendMetricComparison,
} from './types';

const MS_PER_DAY = 86_400_000;

function parseCustomDateBound(value: string | undefined, endOfDay: boolean): number | null {
  if (!value || !value.trim()) return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const suffix = endOfDay ? 'T23:59:59.999Z' : 'T00:00:00.000Z';
    const ms = Date.parse(`${trimmed}${suffix}`);
    return Number.isFinite(ms) ? ms : null;
  }
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

function compareDatesNewestFirst(
  aMs: number | null,
  aId: string,
  bMs: number | null,
  bId: string,
): number {
  if (aMs !== null && bMs !== null) {
    if (aMs !== bMs) return bMs - aMs;
    return bId.localeCompare(aId);
  }
  if (aMs !== null) return -1;
  if (bMs !== null) return 1;
  return bId.localeCompare(aId);
}

function compareDatesOldestFirst(
  aMs: number | null,
  aId: string,
  bMs: number | null,
  bId: string,
): number {
  if (aMs !== null && bMs !== null) {
    if (aMs !== bMs) return aMs - bMs;
    return aId.localeCompare(bId);
  }
  if (aMs !== null) return -1;
  if (bMs !== null) return 1;
  return aId.localeCompare(bId);
}

export function extractPlayerCohorts(
  bundles: readonly MatchBundle[],
  profile?: AnalyticsProfileInput | null,
): PlayerCohort[] {
  const map = new Map<string, { rawName: string; count: number }>();

  for (const b of bundles) {
    const key = normalizePlayerCohortKey(b.match.playerName);
    const trimmed =
      typeof b.match.playerName === 'string' && b.match.playerName.trim()
        ? b.match.playerName.trim().replace(/\s+/g, ' ')
        : 'Player';
    const existing = map.get(key);
    if (existing) {
      existing.count++;
    } else {
      map.set(key, { rawName: trimmed, count: 1 });
    }
  }

  return [...map.entries()]
    .map(([key, info]) => ({
      key,
      displayName: formatAnalyticsPlayerName(info.rawName, profile),
      matchCount: info.count,
    }))
    .sort((a, b) => b.matchCount - a.matchCount || a.displayName.localeCompare(b.displayName));
}

export function filterMatchBundles(
  bundles: readonly MatchBundle[],
  filter?: AnalyticsFilter,
): MatchBundle[] {
  const statusFilter = filter?.statusFilter ?? 'COMPLETED_AND_ACTIVE';
  const datePreset = filter?.datePreset ?? 'ALL_TIME';
  const referenceNowMs =
    typeof filter?.referenceNowMs === 'number' && Number.isFinite(filter.referenceNowMs)
      ? filter.referenceNowMs
      : Date.now();
  const sortOrder = filter?.sortOrder ?? 'newest';

  const customStartMs =
    datePreset === 'CUSTOM' ? parseCustomDateBound(filter?.customStartDate, false) : null;
  const customEndMs =
    datePreset === 'CUSTOM' ? parseCustomDateBound(filter?.customEndDate, true) : null;

  let presetCutoffMs: number | null = null;
  if (datePreset === '7D') presetCutoffMs = referenceNowMs - 7 * MS_PER_DAY;
  else if (datePreset === '30D') presetCutoffMs = referenceNowMs - 30 * MS_PER_DAY;
  else if (datePreset === '90D') presetCutoffMs = referenceNowMs - 90 * MS_PER_DAY;
  else if (datePreset === 'SEASON') {
    const year = new Date(referenceNowMs).getUTCFullYear();
    presetCutoffMs = Date.UTC(year, 0, 1, 0, 0, 0, 0);
  }

  const surfaceFilter =
    filter?.surface && filter.surface !== 'ALL'
      ? normalizeSurface(filter.surface)
      : null;
  const formatFilter =
    filter?.format && filter.format !== 'ALL'
      ? normalizeFormat(filter.format)
      : null;
  const opponentFilter =
    filter?.opponent && filter.opponent !== 'ALL'
      ? filter.opponent.trim().toLowerCase()
      : null;
  const cohortFilter =
    filter?.playerCohort && filter.playerCohort !== 'ALL'
      ? filter.playerCohort.trim().toLowerCase()
      : null;

  const filtered = bundles.filter((bundle) => {
    const m = bundle.match;
    const normStatus = normalizeMatchStatus(m.status);
    const reason =
      typeof m.completionReason === 'string'
        ? m.completionReason.trim().toUpperCase()
        : '';

    const isAbandonedOrCancel = normStatus === 'ABANDONED' || reason === 'CANCEL';

    if (statusFilter === 'COMPLETED_ONLY') {
      if (normStatus !== 'COMPLETED' || isAbandonedOrCancel) return false;
    } else if (statusFilter === 'COMPLETED_AND_ACTIVE') {
      if (isAbandonedOrCancel) return false;
      if (
        normStatus !== 'COMPLETED' &&
        normStatus !== 'IN_PROGRESS' &&
        normStatus !== 'SUSPENDED'
      ) {
        return false;
      }
    }

    if (cohortFilter && normalizePlayerCohortKey(m.playerName) !== cohortFilter) {
      return false;
    }

    if (surfaceFilter && normalizeSurface(m.surface) !== surfaceFilter) {
      return false;
    }

    if (formatFilter && normalizeFormat(m.format) !== formatFilter) {
      return false;
    }

    if (opponentFilter && normalizeOpponentName(m.opponentName).key !== opponentFilter) {
      return false;
    }

    if (datePreset !== 'ALL_TIME') {
      const dateMs = parseValidTimestampMs(m.date);
      if (dateMs === null) return false;

      if (presetCutoffMs !== null && dateMs < presetCutoffMs) {
        return false;
      }
      if (datePreset === 'CUSTOM') {
        if (customStartMs !== null && dateMs < customStartMs) return false;
        if (customEndMs !== null && dateMs > customEndMs) return false;
      }
    }

    return true;
  });

  return filtered.slice().sort((a, b) => {
    const aMs = parseValidTimestampMs(a.match.date);
    const bMs = parseValidTimestampMs(b.match.date);
    return sortOrder === 'oldest'
      ? compareDatesOldestFirst(aMs, a.match.id, bMs, b.match.id)
      : compareDatesNewestFirst(aMs, a.match.id, bMs, b.match.id);
  });
}

function buildSplitBuckets(
  matches: readonly MatchAnalytics[],
  getKeyAndLabel: (m: MatchAnalytics) => { key: string; label: string },
): SplitBucket[] {
  const groups = new Map<
    string,
    { label: string; matches: MatchAnalytics[] }
  >();

  for (const m of matches) {
    const { key, label } = getKeyAndLabel(m);
    const existing = groups.get(key);
    if (existing) {
      existing.matches.push(m);
    } else {
      groups.set(key, { label, matches: [m] });
    }
  }

  return [...groups.entries()]
    .map(([key, group]) => {
      let decidedMatchesCount = 0;
      let wins = 0;
      let losses = 0;
      let totalPoints = 0;
      let pointsWon = 0;
      let svcWon = 0;
      let svcTotal = 0;
      let retWon = 0;
      let retTotal = 0;
      let playerUe = 0;
      let eligibleClassified = 0;

      for (const m of group.matches) {
        if (m.outcome.isDecided) {
          decidedMatchesCount++;
          if (m.outcome.outcome === 'WIN') wins++;
          else if (m.outcome.outcome === 'LOSS') losses++;
        }
        totalPoints += m.totalPoints;
        pointsWon += m.pointsWon;
        svcWon += m.serveReturn.servicePoints.numerator;
        svcTotal += m.serveReturn.servicePoints.denominator;
        retWon += m.serveReturn.returnPoints.numerator;
        retTotal += m.serveReturn.returnPoints.denominator;
        if (!m.classifications.partialLog) {
          playerUe += m.classifications.playerUnforcedErrors;
          eligibleClassified += m.classifications.classifiedPoints;
        }
      }

      return {
        key,
        label: group.label,
        matchesCount: group.matches.length,
        decidedMatchesCount,
        wins,
        losses,
        totalPoints,
        matchWinPct: buildProportion(wins, decidedMatchesCount, 2),
        pointsWon: buildProportion(pointsWon, totalPoints, 30),
        servicePointsWon: buildProportion(svcWon, svcTotal, 30),
        returnPointsWon: buildProportion(retWon, retTotal, 30),
        playerUeRate: buildProportion(playerUe, eligibleClassified, 30),
        meetsSampleGate: group.matches.length >= 2 && totalPoints >= 30,
      };
    })
    .sort(
      (a, b) =>
        b.matchesCount - a.matchesCount ||
        b.totalPoints - a.totalPoints ||
        a.label.localeCompare(b.label),
    );
}

function buildTrendComparison(
  id: string,
  label: string,
  recentMatches: readonly MatchAnalytics[],
  priorMatches: readonly MatchAnalytics[],
  extract: (m: MatchAnalytics) => { num: number; den: number; included: boolean },
): TrendMetricComparison {
  const TREND_MIN_WINDOW_POINTS = 40;
  const TREND_MIN_MATCHES = 2;

  let k1 = 0;
  let n1 = 0;
  for (const m of recentMatches) {
    const r = extract(m);
    if (!r.included) continue;
    k1 += r.num;
    n1 += r.den;
  }

  let k2 = 0;
  let n2 = 0;
  for (const m of priorMatches) {
    const r = extract(m);
    if (!r.included) continue;
    k2 += r.num;
    n2 += r.den;
  }

  const recentLoggedPoints = recentMatches.reduce((sum, m) => sum + m.totalPoints, 0);
  const priorLoggedPoints = priorMatches.reduce((sum, m) => sum + m.totalPoints, 0);
  const recentStat = buildProportion(k1, n1, TREND_MIN_WINDOW_POINTS);
  const priorStat = buildProportion(k2, n2, TREND_MIN_WINDOW_POINTS);
  const rawZTest = twoProportionZTest(k1, n1, k2, n2, 1);
  const meetsGate =
    recentLoggedPoints >= TREND_MIN_WINDOW_POINTS &&
    priorLoggedPoints >= TREND_MIN_WINDOW_POINTS &&
    recentMatches.length >= TREND_MIN_MATCHES &&
    priorMatches.length >= TREND_MIN_MATCHES;
  const passesSignificanceAndEffect =
    meetsGate &&
    rawZTest.z !== null &&
    rawZTest.deltaPct !== null &&
    Math.abs(rawZTest.z) >= 1.645 &&
    Math.abs(rawZTest.deltaPct) >= 6.0;
  const zTest = {
    ...rawZTest,
    significant: passesSignificanceAndEffect,
  };
  const direction: TrendMetricComparison['direction'] =
    passesSignificanceAndEffect
      ? zTest.deltaPct !== null && zTest.deltaPct > 0
        ? 'UP'
        : 'DOWN'
      : 'FLAT';

  return {
    id,
    label,
    recent: recentStat,
    prior: priorStat,
    zTest,
    direction,
    meetsGate,
  };
}

function computeRecentVsPriorTrends(
  matches: readonly MatchAnalytics[],
  requestedWindowSize: number,
): RecentVsPriorTrends {
  const windowSize = Number.isFinite(requestedWindowSize)
    ? Math.min(20, Math.max(1, Math.floor(requestedWindowSize)))
    : 3;
  const withPointsNewestFirst = matches
    .filter((m) => m.outcome.normalizedStatus === 'COMPLETED' && !m.outcome.isAbandoned && m.totalPoints >= 1)
    .slice()
    .sort((a, b) =>
      compareDatesNewestFirst(a.parsedDateMs, a.match.id, b.parsedDateMs, b.match.id),
    );

  const recentMatches = withPointsNewestFirst.slice(0, windowSize);
  const priorMatches = withPointsNewestFirst.slice(windowSize);

  const metrics: TrendMetricComparison[] = [
    buildTrendComparison('match_win', 'Match Win %', recentMatches, priorMatches, (m) => ({
      num: m.outcome.outcome === 'WIN' ? 1 : 0,
      den: m.outcome.isDecided ? 1 : 0,
      included: m.outcome.isDecided,
    })),
    buildTrendComparison('set_win', 'Set Win %', recentMatches, priorMatches, (m) => ({
      num: m.outcome.setsWon,
      den: m.outcome.setsWon + m.outcome.setsLost,
      included: m.outcome.setsWon + m.outcome.setsLost > 0,
    })),
    buildTrendComparison('total_points_won', 'Total Points Won %', recentMatches, priorMatches, (m) => ({
      num: m.pointsWon,
      den: m.totalPoints,
      included: m.totalPoints > 0,
    })),
    buildTrendComparison('service_points_won', 'Service Points Won %', recentMatches, priorMatches, (m) => ({
      num: m.serveReturn.servicePoints.numerator,
      den: m.serveReturn.servicePoints.denominator,
      included: m.serveReturn.servicePoints.denominator > 0,
    })),
    buildTrendComparison('return_points_won', 'Return Points Won %', recentMatches, priorMatches, (m) => ({
      num: m.serveReturn.returnPoints.numerator,
      den: m.serveReturn.returnPoints.denominator,
      included: m.serveReturn.returnPoints.denominator > 0,
    })),
    buildTrendComparison('service_games_held', 'Service Hold %', recentMatches, priorMatches, (m) => ({
      num: m.serveReturn.serviceGamesHeld.numerator,
      den: m.serveReturn.serviceGamesHeld.denominator,
      included: m.serveReturn.serviceGamesHeld.denominator > 0,
    })),
    buildTrendComparison('return_games_broken', 'Return Break %', recentMatches, priorMatches, (m) => ({
      num: m.serveReturn.returnGamesBroken.numerator,
      den: m.serveReturn.returnGamesBroken.denominator,
      included: m.serveReturn.returnGamesBroken.denominator > 0,
    })),
    buildTrendComparison('bp_converted', 'Break Points Converted %', recentMatches, priorMatches, (m) => ({
      num: m.pressure.breakPointsCreated.numerator,
      den: m.pressure.breakPointsCreated.denominator,
      included: m.pressure.breakPointsCreated.denominator > 0,
    })),
    buildTrendComparison('bp_saved', 'Break Points Saved %', recentMatches, priorMatches, (m) => ({
      num: m.pressure.breakPointsFaced.numerator,
      den: m.pressure.breakPointsFaced.denominator,
      included: m.pressure.breakPointsFaced.denominator > 0,
    })),
    buildTrendComparison('player_winner_rate', 'Ace + Winner Rate', recentMatches, priorMatches, (m) => ({
      num: m.classifications.playerWinners + m.classifications.playerAces,
      den: m.classifications.classifiedPoints,
      included: !m.classifications.partialLog && m.classifications.classifiedPoints > 0,
    })),
    buildTrendComparison('player_ue_rate', 'Unforced Error Rate', recentMatches, priorMatches, (m) => ({
      num: m.classifications.playerUnforcedErrors,
      den: m.classifications.classifiedPoints,
      included: !m.classifications.partialLog && m.classifications.classifiedPoints > 0,
    })),
  ];

  return {
    windowSize,
    recentMatchIds: recentMatches.map((m) => m.match.id),
    priorMatchIds: priorMatches.map((m) => m.match.id),
    recentMatchCount: recentMatches.length,
    priorMatchCount: priorMatches.length,
    hasEnoughMatches: recentMatches.length >= 2 && priorMatches.length >= 2,
    metrics,
  };
}

export function computeCareerAnalytics(
  bundles: readonly MatchBundle[],
  filter?: AnalyticsFilter,
  options?: ComputeMatchOptions,
): CareerAnalytics {
  const cohorts = extractPlayerCohorts(bundles, options?.playerProfile);

  const surfaceSet = new Set<string>();
  const formatSet = new Set<string>();
  const opponentMap = new Map<string, string>();
  for (const b of bundles) {
    surfaceSet.add(normalizeSurface(b.match.surface));
    formatSet.add(normalizeFormat(b.match.format));
    const opp = normalizeOpponentName(b.match.opponentName);
    if (!opponentMap.has(opp.key)) opponentMap.set(opp.key, opp.label);
  }

  const availableSurfaces = [...surfaceSet].sort((a, b) => a.localeCompare(b));
  const availableFormats = [...formatSet].sort((a, b) => a.localeCompare(b));
  const availableOpponents = [...opponentMap.entries()]
    .map(([key, label]) => ({ key, label }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const filteredBundles = filterMatchBundles(bundles, filter);
  const matches = filteredBundles.map((b) => computeMatchAnalytics(b, options));

  const statusBreakdown = {
    decidedWins: 0,
    decidedLosses: 0,
    forfeitWins: 0,
    forfeitLosses: 0,
    inProgressCount: 0,
    suspendedCount: 0,
    abandonedCount: 0,
    undecidedCompletedCount: 0,
  };

  let matchesDecided = 0;
  let totalWins = 0;
  let setsWon = 0;
  let setsLost = 0;
  let gamesWon = 0;
  let gamesLost = 0;
  let pointsWon = 0;
  let pointsLost = 0;
  let totalPoints = 0;

  const allPoints: TimelinePointRow[] = [];
  const allGames: ReplayedGame[] = [];
  const playerWinnerPoints: TimelinePointRow[] = [];
  const excludedPartialLogMatchIds: string[] = [];

  let allClassifiedPoints = 0;
  let eligibleClassifiedPoints = 0;
  let eligPlayerWinners = 0;
  let eligOpponentWinners = 0;
  let eligPlayerAces = 0;
  let eligOpponentAces = 0;
  let eligPlayerUe = 0;
  let eligOpponentUe = 0;
  let eligFeDrawn = 0;
  let eligFeConceded = 0;
  let eligPlayerDf = 0;
  let eligOpponentDf = 0;

  const integrity: DataIntegrityReport = {
    orphanedRecords: 0,
    invalidAces: 0,
    invalidDoubleFaults: 0,
    anomalies: 0,
    invalidTimestamps: 0,
    warnings: [],
  };

  for (const m of matches) {
    switch (m.outcome.bucket) {
      case 'DECIDED_WIN':
        statusBreakdown.decidedWins++;
        matchesDecided++;
        totalWins++;
        break;
      case 'DECIDED_LOSS':
        statusBreakdown.decidedLosses++;
        matchesDecided++;
        break;
      case 'FORFEIT_WIN':
        statusBreakdown.forfeitWins++;
        matchesDecided++;
        totalWins++;
        break;
      case 'FORFEIT_LOSS':
        statusBreakdown.forfeitLosses++;
        matchesDecided++;
        break;
      case 'IN_PROGRESS':
        statusBreakdown.inProgressCount++;
        break;
      case 'SUSPENDED':
        statusBreakdown.suspendedCount++;
        break;
      case 'ABANDONED':
        statusBreakdown.abandonedCount++;
        break;
      case 'UNDECIDED_COMPLETED':
        statusBreakdown.undecidedCompletedCount++;
        break;
    }

    setsWon += m.outcome.setsWon;
    setsLost += m.outcome.setsLost;
    gamesWon += m.outcome.gamesWon;
    gamesLost += m.outcome.gamesLost;
    pointsWon += m.pointsWon;
    pointsLost += m.pointsLost;
    totalPoints += m.totalPoints;

    for (const pt of m.timeline.points) {
      allPoints.push(pt);
      if (pt.winner === 'PLAYER' && pt.normalizedClassification === 'WINNER') {
        playerWinnerPoints.push(pt);
      }
    }
    for (const g of m.timeline.games) {
      allGames.push(g);
    }

    allClassifiedPoints += m.classifications.classifiedPoints;

    if (m.totalPoints > 0 && m.classifications.partialLog) {
      excludedPartialLogMatchIds.push(m.match.id);
    } else {
      eligibleClassifiedPoints += m.classifications.classifiedPoints;
      eligPlayerWinners += m.classifications.playerWinners;
      eligOpponentWinners += m.classifications.opponentWinners;
      eligPlayerAces += m.classifications.playerAces;
      eligOpponentAces += m.classifications.opponentAces;
      eligPlayerUe += m.classifications.playerUnforcedErrors;
      eligOpponentUe += m.classifications.opponentUnforcedErrors;
      eligFeDrawn += m.classifications.forcedErrorsDrawn;
      eligFeConceded += m.classifications.forcedErrorsConceded;
      eligPlayerDf += m.classifications.playerDoubleFaults;
      eligOpponentDf += m.classifications.opponentDoubleFaults;
    }

    integrity.orphanedRecords += m.integrity.orphanedRecords;
    integrity.invalidAces += m.integrity.invalidAces;
    integrity.invalidDoubleFaults += m.integrity.invalidDoubleFaults;
    integrity.anomalies += m.integrity.anomalies;
    integrity.invalidTimestamps += m.integrity.invalidTimestamps;
  }

  if (integrity.orphanedRecords > 0) {
    integrity.warnings.push(
      `Excluded ${integrity.orphanedRecords} orphaned record(s) across matches.`,
    );
  }
  if (integrity.invalidAces > 0) {
    integrity.warnings.push(
      `Excluded ${integrity.invalidAces} invalid Ace record(s) across matches.`,
    );
  }
  if (integrity.invalidDoubleFaults > 0) {
    integrity.warnings.push(
      `Excluded ${integrity.invalidDoubleFaults} invalid Double Fault record(s) across matches.`,
    );
  }
  if (integrity.invalidTimestamps > 0) {
    integrity.warnings.push(
      `${integrity.invalidTimestamps} point(s) had invalid timestamps.`,
    );
  }
  if (integrity.anomalies > 0) {
    integrity.warnings.push(
      `Sanitized ${integrity.anomalies} data anomaly record(s) across matches.`,
    );
  }

  const classificationCoveragePct = pct(allClassifiedPoints, totalPoints);
  const classifications: ClassificationCounts = {
    totalPoints,
    classifiedPoints: allClassifiedPoints,
    unclassifiedPoints: totalPoints - allClassifiedPoints,
    classificationCoveragePct,
    coverageWarning:
      classificationCoveragePct !== null && classificationCoveragePct < 85,
    partialLog: classificationCoveragePct !== null && classificationCoveragePct < 60,
    playerWinners: eligPlayerWinners,
    opponentWinners: eligOpponentWinners,
    playerAces: eligPlayerAces,
    opponentAces: eligOpponentAces,
    playerUnforcedErrors: eligPlayerUe,
    opponentUnforcedErrors: eligOpponentUe,
    forcedErrorsDrawn: eligFeDrawn,
    forcedErrorsConceded: eligFeConceded,
    playerDoubleFaults: eligPlayerDf,
    opponentDoubleFaults: eligOpponentDf,
    hasDoubleFaults: eligPlayerDf + eligOpponentDf > 0,
    winnerToUeRatio: safeDiv(eligPlayerWinners + eligPlayerAces, eligPlayerUe),
    netAggressionMargin:
      eligPlayerWinners + eligPlayerAces + eligFeDrawn - eligPlayerUe,
    playerWinnerRate: buildProportion(eligPlayerWinners, eligibleClassifiedPoints, 15),
    opponentWinnerRate: buildProportion(
      eligOpponentWinners,
      eligibleClassifiedPoints,
      15,
    ),
    playerUeRate: buildProportion(eligPlayerUe, eligibleClassifiedPoints, 15),
    opponentUeRate: buildProportion(eligOpponentUe, eligibleClassifiedPoints, 15),
    forcedErrorsDrawnRate: buildProportion(eligFeDrawn, eligibleClassifiedPoints, 15),
    forcedErrorsConcededRate: buildProportion(
      eligFeConceded,
      eligibleClassifiedPoints,
      15,
    ),
  };

  const serveReturn = computeServeReturnMetrics(allPoints, allGames);
  const playerShotBreakdown = buildShotTypeBreakdown(playerWinnerPoints);
  const pressure = computePressureMetrics(allPoints, allGames);
  const flags = mergeFlagSummaries(matches.map((m) => m.flags));

  const splits = {
    bySurface: buildSplitBuckets(matches, (m) => ({
      key: m.normalizedSurface,
      label: formatSurfaceLabel(m.normalizedSurface),
    })),
    byFormat: buildSplitBuckets(matches, (m) => ({
      key: m.normalizedFormat,
      label: formatFormatLabel(m.normalizedFormat),
    })),
    byOpponent: buildSplitBuckets(matches, (m) => ({
      key: m.opponentKey,
      label: m.normalizedOpponent,
    })),
  };

  const trends = computeRecentVsPriorTrends(matches, filter?.recentWindowSize ?? 3);

  const matchSeries: MatchTrendPoint[] = matches
    .filter((m) => m.outcome.normalizedStatus === 'COMPLETED' && !m.outcome.isAbandoned && m.totalPoints > 0)
    .sort((a, b) =>
      compareDatesOldestFirst(a.parsedDateMs, a.match.id, b.parsedDateMs, b.match.id),
    )
    .map((m) => ({
      matchId: m.match.id,
      date: m.match.date,
      parsedDateMs: m.parsedDateMs,
      opponentName: m.normalizedOpponent,
      statusLabel: m.outcome.statusLabel,
      isDecided: m.outcome.isDecided,
      outcome: m.outcome.outcome,
      pointsWonPct: m.totalPointsWon.pct,
      servicePointsWonPct: m.serveReturn.servicePoints.pct,
      returnPointsWonPct: m.serveReturn.returnPoints.pct,
      winnerRatePct: m.classifications.partialLog
        ? null
        : m.classifications.playerWinnerRate.pct,
      playerUeRatePct: m.classifications.partialLog
        ? null
        : m.classifications.playerUeRate.pct,
      winnerToUeRatio: m.classifications.partialLog ? null : m.classifications.winnerToUeRatio,
      winnerAndAceCount: m.classifications.partialLog
        ? null
        : m.classifications.playerWinners + m.classifications.playerAces,
      playerUeCount: m.classifications.partialLog ? null : m.classifications.playerUnforcedErrors,
      partialLog: m.classifications.partialLog,
      totalPoints: m.totalPoints,
    }));

  return {
    hasData: matches.length > 0,
    matchesRecorded: matches.length,
    matchesDecided,
    statusBreakdown,
    matchWinPct: buildProportion(totalWins, matchesDecided, 2),
    setsWon,
    setsLost,
    setWinPct: buildProportion(setsWon, setsWon + setsLost, 3),
    gamesWon,
    gamesLost,
    gameWinPct: buildProportion(gamesWon, gamesWon + gamesLost, 3),
    pointsWon,
    pointsLost,
    totalPoints,
    totalPointsWon: buildProportion(pointsWon, totalPoints, 15),
    serveReturn,
    classifications,
    excludedPartialLogMatchIds,
    playerShotBreakdown,
    pressure,
    flags,
    splits,
    trends,
    matchSeries,
    matches,
    cohorts,
    availableSurfaces,
    availableFormats,
    availableOpponents,
    integrity,
  };
}
