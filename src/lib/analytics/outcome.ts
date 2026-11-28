import {
  getSetsToWin,
  isValidSide,
  normalizeMatchStatus,
  parseTargetGames,
  sanitizeNonNegativeInt,
} from './rules';
import type {
  AnalyticsGame,
  AnalyticsMatch,
  AnalyticsPoint,
  AnalyticsSet,
  MatchBucket,
  MatchOutcome,
  OutcomeSource,
  PlayerSide,
  ResolvedMatchOutcome,
  SetScoreLine,
} from './types';

function uniqueById<T extends { id: string }>(rows: readonly T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

export function resolveIsMatchTiebreak(
  game: Pick<AnalyticsGame, 'isTiebreak' | 'isMatchTiebreak' | 'gameNumber'>,
  set: Pick<AnalyticsSet, 'tiebreak'>,
): boolean {
  return Boolean(
    game.isMatchTiebreak ?? (game.isTiebreak && set.tiebreak && game.gameNumber === 1),
  );
}

export function buildSetScoreLine(
  set: AnalyticsSet,
  gamesInSet: readonly AnalyticsGame[],
  pointsByGame?: ReadonlyMap<string, readonly AnalyticsPoint[]>,
): SetScoreLine {
  const matchTbGame = gamesInSet.find((g) => resolveIsMatchTiebreak(g, set));
  const isMatchTiebreak = Boolean(matchTbGame);
  const setTbGame = !isMatchTiebreak
    ? gamesInSet.find((g) => Boolean(g.isTiebreak))
    : undefined;
  const tbGame = matchTbGame ?? setTbGame;
  const isTiebreak = Boolean(tbGame) || (gamesInSet.length === 0 && Boolean(set.tiebreak));

  let playerGames = 0;
  let opponentGames = 0;

  if (gamesInSet.length > 0) {
    for (const g of gamesInSet) {
      if (resolveIsMatchTiebreak(g, set)) continue;
      if (g.winner === 'PLAYER') playerGames++;
      else if (g.winner === 'OPPONENT') opponentGames++;
    }
  } else {
    playerGames = sanitizeNonNegativeInt(set.playerGames).value;
    opponentGames = sanitizeNonNegativeInt(set.opponentGames).value;
  }

  let tiebreakPoints: { player: number; opponent: number } | null = null;
  if (tbGame && pointsByGame) {
    const tbPts = pointsByGame.get(tbGame.id) ?? [];
    if (tbPts.length > 0) {
      let player = 0;
      let opponent = 0;
      for (const pt of tbPts) {
        if (pt.winner === 'PLAYER') player++;
        else if (pt.winner === 'OPPONENT') opponent++;
      }
      tiebreakPoints = { player, opponent };
    }
  }

  const winner: PlayerSide | null = isValidSide(set.winner)
    ? set.winner
    : matchTbGame && isValidSide(matchTbGame.winner)
      ? matchTbGame.winner
      : null;

  let displayScore: string;
  if (isMatchTiebreak) {
    displayScore = tiebreakPoints
      ? `[${tiebreakPoints.player}–${tiebreakPoints.opponent}]`
      : '[Match TB]';
  } else if (isTiebreak && tiebreakPoints) {
    displayScore = `${playerGames}–${opponentGames} (${tiebreakPoints.player}–${tiebreakPoints.opponent})`;
  } else {
    displayScore = `${playerGames}–${opponentGames}`;
  }

  return {
    setId: set.id,
    setNumber: sanitizeNonNegativeInt(set.setNumber, 1).value,
    playerGames,
    opponentGames,
    winner,
    isTiebreak,
    isMatchTiebreak,
    tiebreakPoints,
    displayScore,
    isCompleted: winner !== null,
  };
}

function inferSetWinnerFromGames(
  set: AnalyticsSet,
  gamesInSet: readonly AnalyticsGame[],
  targetGames: number,
): PlayerSide | null {
  if (isValidSide(set.winner)) return set.winner;
  if (gamesInSet.length === 0) return null;

  const matchTbGame = gamesInSet.find((g) => resolveIsMatchTiebreak(g, set));
  if (matchTbGame) {
    return isValidSide(matchTbGame.winner) ? matchTbGame.winner : null;
  }

  const setTbGame = gamesInSet.find((g) => Boolean(g.isTiebreak));
  if (setTbGame && isValidSide(setTbGame.winner)) {
    return setTbGame.winner;
  }

  let pg = 0;
  let og = 0;
  for (const g of gamesInSet) {
    if (g.winner === 'PLAYER') pg++;
    else if (g.winner === 'OPPONENT') og++;
  }

  if ((pg >= targetGames || og >= targetGames) && Math.abs(pg - og) >= 2) {
    return pg > og ? 'PLAYER' : 'OPPONENT';
  }

  return null;
}

export function resolveMatchOutcome(
  match: AnalyticsMatch,
  sets: readonly AnalyticsSet[],
  games: readonly AnalyticsGame[],
  points: readonly AnalyticsPoint[] = [],
): ResolvedMatchOutcome {
  const rawStatus = typeof match.status === 'string' ? match.status : '';
  const normalizedStatus = normalizeMatchStatus(rawStatus);
  const completionReason =
    typeof match.completionReason === 'string' && match.completionReason.trim()
      ? match.completionReason.trim().toUpperCase()
      : null;

  const matchSets = uniqueById(sets.filter((s) => s.matchId === match.id))
    .sort(
      (a, b) =>
        sanitizeNonNegativeInt(a.setNumber).value - sanitizeNonNegativeInt(b.setNumber).value ||
        a.id.localeCompare(b.id),
    );

  const setMap = new Map<string, AnalyticsSet>(matchSets.map((s) => [s.id, s]));
  const gamesBySet = new Map<string, AnalyticsGame[]>();
  for (const s of matchSets) {
    gamesBySet.set(s.id, []);
  }

  const matchGames = uniqueById(
    games.filter((g) => g.matchId === match.id && setMap.has(g.setId)),
  )
    .sort((a, b) => {
      const sa = sanitizeNonNegativeInt(setMap.get(a.setId)?.setNumber).value;
      const sb = sanitizeNonNegativeInt(setMap.get(b.setId)?.setNumber).value;
      return (
        sa - sb ||
        sanitizeNonNegativeInt(a.gameNumber).value - sanitizeNonNegativeInt(b.gameNumber).value ||
        a.id.localeCompare(b.id)
      );
    });

  for (const g of matchGames) {
    gamesBySet.get(g.setId)?.push(g);
  }

  const gameSet = new Set(matchGames.map((g) => g.id));
  const pointsByGame = new Map<string, AnalyticsPoint[]>();
  for (const pt of uniqueById(points.filter((point) =>
    point.matchId === match.id && gameSet.has(point.gameId),
  ))) {
    if (!isValidSide(pt.winner)) continue;
    const list = pointsByGame.get(pt.gameId);
    if (list) list.push(pt);
    else pointsByGame.set(pt.gameId, [pt]);
  }

  const setScoreLines: SetScoreLine[] = [];
  let setsWon = 0;
  let setsLost = 0;
  let gamesWon = 0;
  let gamesLost = 0;
  let usedInferred = false;
  const canInferSetWinners = normalizedStatus === 'COMPLETED' &&
    completionReason !== 'CANCEL' &&
    completionReason !== 'PLAYER_FORFEIT' &&
    completionReason !== 'OPPONENT_FORFEIT';
  const targetGames =
    typeof match.targetGames === 'number' &&
    Number.isFinite(match.targetGames) &&
    match.targetGames > 0
      ? match.targetGames
      : parseTargetGames(match.format ?? '');

  for (const s of matchSets) {
    const gamesInSet = gamesBySet.get(s.id) ?? [];
    const recordedLine = buildSetScoreLine(s, gamesInSet, pointsByGame);
    const inferredWinner = canInferSetWinners && !isValidSide(s.winner)
      ? inferSetWinnerFromGames(s, gamesInSet, targetGames)
      : null;
    if (inferredWinner) usedInferred = true;
    const line = inferredWinner
      ? { ...recordedLine, winner: inferredWinner, isCompleted: true }
      : recordedLine;
    setScoreLines.push(line);

    if (line.winner === 'PLAYER') setsWon++;
    else if (line.winner === 'OPPONENT') setsLost++;

    if (gamesInSet.length > 0) {
      gamesWon += line.playerGames;
      gamesLost += line.opponentGames;
    }
  }

  const activeScoreParts = setScoreLines
    .filter((line) => {
      const gamesInSet = gamesBySet.get(line.setId) ?? [];
      const hasPoints = gamesInSet.some((g) => (pointsByGame.get(g.id)?.length ?? 0) > 0);
      return (
        line.isCompleted ||
        line.playerGames > 0 ||
        line.opponentGames > 0 ||
        line.tiebreakPoints !== null ||
        hasPoints
      );
    })
    .map((line) => line.displayScore);

  const scoreSummary =
    activeScoreParts.length > 0
      ? activeScoreParts.join(', ')
      : setScoreLines.length > 0
        ? setScoreLines[0].displayScore
        : '—';

  const base = {
    matchId: match.id,
    rawStatus,
    normalizedStatus,
    completionReason,
    setsWon,
    setsLost,
    gamesWon,
    gamesLost,
    setScoreLines,
    scoreSummary,
  };

  if (normalizedStatus === 'ABANDONED' || completionReason === 'CANCEL') {
    return {
      ...base,
      isDecided: false,
      outcome: null,
      officialWinner: null,
      outcomeSource: 'UNDECIDED',
      isForfeit: false,
      isAbandoned: true,
      isInProgress: false,
      isSuspended: false,
      bucket: 'ABANDONED',
      statusLabel: 'Abandoned',
    };
  }

  if (normalizedStatus === 'IN_PROGRESS') {
    return {
      ...base,
      isDecided: false,
      outcome: null,
      officialWinner: null,
      outcomeSource: 'UNDECIDED',
      isForfeit: false,
      isAbandoned: false,
      isInProgress: true,
      isSuspended: false,
      bucket: 'IN_PROGRESS',
      statusLabel: 'In Progress',
    };
  }

  if (normalizedStatus === 'SUSPENDED') {
    return {
      ...base,
      isDecided: false,
      outcome: null,
      officialWinner: null,
      outcomeSource: 'UNDECIDED',
      isForfeit: false,
      isAbandoned: false,
      isInProgress: false,
      isSuspended: true,
      bucket: 'SUSPENDED',
      statusLabel: 'Suspended',
    };
  }

  if (normalizedStatus === 'COMPLETED') {
    if (completionReason === 'PLAYER_FORFEIT') {
      return {
        ...base,
        isDecided: true,
        outcome: 'LOSS',
        officialWinner: 'OPPONENT',
        outcomeSource: 'FORFEIT',
        isForfeit: true,
        isAbandoned: false,
        isInProgress: false,
        isSuspended: false,
        bucket: 'FORFEIT_LOSS',
        statusLabel: 'Lost (Forfeit)',
      };
    }

    if (completionReason === 'OPPONENT_FORFEIT') {
      return {
        ...base,
        isDecided: true,
        outcome: 'WIN',
        officialWinner: 'PLAYER',
        outcomeSource: 'FORFEIT',
        isForfeit: true,
        isAbandoned: false,
        isInProgress: false,
        isSuspended: false,
        bucket: 'FORFEIT_WIN',
        statusLabel: 'Won (Forfeit)',
      };
    }

    if (isValidSide(match.winner)) {
      const outcome: MatchOutcome = match.winner === 'PLAYER' ? 'WIN' : 'LOSS';
      const bucket: MatchBucket = outcome === 'WIN' ? 'DECIDED_WIN' : 'DECIDED_LOSS';
      return {
        ...base,
        isDecided: true,
        outcome,
        officialWinner: match.winner,
        outcomeSource: 'MATCH_WINNER',
        isForfeit: false,
        isAbandoned: false,
        isInProgress: false,
        isSuspended: false,
        bucket,
        statusLabel: outcome === 'WIN' ? 'Won' : 'Lost',
      };
    }

    // Natural match-point completion or legacy COMPLETED record without DBMatch.winner
    const setsToWin = getSetsToWin(match.format ?? '');

    let resolvedOutcome: MatchOutcome | null = null;
    let source: OutcomeSource = 'UNDECIDED';

    if (setsWon >= setsToWin && setsWon > setsLost) {
      resolvedOutcome = 'WIN';
      source = usedInferred ? 'INFERRED_SETS' : 'SET_WINNERS';
    } else if (setsLost >= setsToWin && setsLost > setsWon) {
      resolvedOutcome = 'LOSS';
      source = usedInferred ? 'INFERRED_SETS' : 'SET_WINNERS';
    } else if (setsWon !== setsLost) {
      resolvedOutcome = setsWon > setsLost ? 'WIN' : 'LOSS';
      source = 'INFERRED_SETS';
    }

    if (resolvedOutcome !== null) {
      const officialWinner: PlayerSide = resolvedOutcome === 'WIN' ? 'PLAYER' : 'OPPONENT';
      const bucket: MatchBucket =
        resolvedOutcome === 'WIN' ? 'DECIDED_WIN' : 'DECIDED_LOSS';
      return {
        ...base,
        isDecided: true,
        outcome: resolvedOutcome,
        officialWinner,
        outcomeSource: source,
        isForfeit: false,
        isAbandoned: false,
        isInProgress: false,
        isSuspended: false,
        bucket,
        statusLabel: resolvedOutcome === 'WIN' ? 'Won' : 'Lost',
      };
    }

    return {
      ...base,
      isDecided: false,
      outcome: null,
      officialWinner: null,
      outcomeSource: 'UNDECIDED',
      isForfeit: false,
      isAbandoned: false,
      isInProgress: false,
      isSuspended: false,
      bucket: 'UNDECIDED_COMPLETED',
      statusLabel: 'Completed (Result unclear)',
    };
  }

  return {
    ...base,
    isDecided: false,
    outcome: null,
    officialWinner: null,
    outcomeSource: 'UNDECIDED',
    isForfeit: false,
    isAbandoned: false,
    isInProgress: false,
    isSuspended: false,
    bucket: 'UNDECIDED_COMPLETED',
    statusLabel: 'Unknown Status',
  };
}
