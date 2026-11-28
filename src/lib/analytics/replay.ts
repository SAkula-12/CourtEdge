import { resolveIsMatchTiebreak } from './outcome';
import {
  ALLOWED_FLAGS,
  POINT_LABELS,
  getSetsToWin,
  isValidSide,
  normalizeShotType,
  parseTargetGames,
  parseValidTimestampMs,
  resolvePointClassification,
  sanitizeNonNegativeInt,
  sanitizeNoteText,
  tiebreakServerForPoint,
} from './rules';
import type {
  AnalyticsGame,
  AnalyticsMatch,
  AnalyticsPoint,
  AnalyticsSet,
  DataIntegrityReport,
  FlagType,
  MatchTimeline,
  PlayerSide,
  PressureFlags,
  ReplayedGame,
  SetBoundaryMarker,
  TimelinePointRow,
} from './types';

export function parsePointFlags(rawFlags: unknown): FlagType[] {
  if (typeof rawFlags !== 'string' || !rawFlags.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(rawFlags);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<FlagType>();
    for (const item of parsed) {
      if (typeof item === 'string' && ALLOWED_FLAGS.includes(item as FlagType)) {
        seen.add(item as FlagType);
      }
    }
    return [...seen];
  } catch {
    return [];
  }
}

function formatPrePointScore(
  pp: number,
  op: number,
  isTiebreak: boolean,
  scoringFormat: 'ad' | 'no-ad',
  server: PlayerSide,
): { isDeuce: boolean; advantage: PlayerSide | null; displayScore: string } {
  if (isTiebreak) {
    return {
      isDeuce: false,
      advantage: null,
      displayScore: `${pp}–${op}`,
    };
  }

  if (pp >= 3 && op >= 3) {
    if (scoringFormat === 'no-ad') {
      if (pp === op) {
        return {
          isDeuce: true,
          advantage: null,
          displayScore: '40–40 No-Ad Deciding',
        };
      }
      const pLbl = pp <= 3 ? POINT_LABELS[pp] : '40';
      const oLbl = op <= 3 ? POINT_LABELS[op] : '40';
      return {
        isDeuce: false,
        advantage: null,
        displayScore: `${pLbl}–${oLbl}`,
      };
    }

    if (pp === op) {
      return {
        isDeuce: true,
        advantage: null,
        displayScore: '40–40 Deuce',
      };
    }

    const advantage: PlayerSide = pp > op ? 'PLAYER' : 'OPPONENT';
    return {
      isDeuce: false,
      advantage,
      displayScore: advantage === server ? 'Ad-In' : 'Ad-Out',
    };
  }

  const pLabel = pp <= 3 ? POINT_LABELS[pp] : '40';
  const oLabel = op <= 3 ? POINT_LABELS[op] : '40';
  return {
    isDeuce: false,
    advantage: null,
    displayScore: `${pLabel}–${oLabel}`,
  };
}

function computePrePointPressureFlags(params: {
  pp: number;
  op: number;
  playerGames: number;
  opponentGames: number;
  playerSets: number;
  opponentSets: number;
  server: PlayerSide;
  isTiebreak: boolean;
  isMatchTiebreak: boolean;
  tbTarget: number;
  scoringFormat: 'ad' | 'no-ad';
  targetGames: number;
  setsToWin: number;
  isDeuce: boolean;
}): PressureFlags {
  const {
    pp,
    op,
    playerGames,
    opponentGames,
    playerSets,
    opponentSets,
    server,
    isTiebreak,
    isMatchTiebreak,
    tbTarget,
    scoringFormat,
    targetGames,
    setsToWin,
    isDeuce,
  } = params;

  let isBreakPointForPlayer = false;
  let isBreakPointAgainstPlayer = false;
  let isNoAdDecidingPoint = false;
  let isPlayerSetPoint = false;
  let isOpponentSetPoint = false;
  let isPlayerMatchPoint = false;
  let isOpponentMatchPoint = false;
  let isHighLeverage = false;

  if (!isTiebreak && !isMatchTiebreak) {
    isNoAdDecidingPoint = scoringFormat === 'no-ad' && pp === 3 && op === 3;
    const playerCanWinGame = isNoAdDecidingPoint || (pp >= 3 && pp > op);
    const opponentCanWinGame = isNoAdDecidingPoint || (op >= 3 && op > pp);

    isBreakPointForPlayer = server === 'OPPONENT' && playerCanWinGame;
    isBreakPointAgainstPlayer = server === 'PLAYER' && opponentCanWinGame;

    isPlayerSetPoint =
      playerCanWinGame &&
      playerGames + 1 >= targetGames &&
      playerGames + 1 - opponentGames >= 2;
    isOpponentSetPoint =
      opponentCanWinGame &&
      opponentGames + 1 >= targetGames &&
      opponentGames + 1 - playerGames >= 2;

    isPlayerMatchPoint = isPlayerSetPoint && playerSets + 1 >= setsToWin;
    isOpponentMatchPoint = isOpponentSetPoint && opponentSets + 1 >= setsToWin;

    isHighLeverage =
      isBreakPointForPlayer ||
      isBreakPointAgainstPlayer ||
      isPlayerSetPoint ||
      isOpponentSetPoint ||
      isPlayerMatchPoint ||
      isOpponentMatchPoint ||
      isDeuce ||
      (pp === 2 && op === 2);
  } else {
    const playerCanWinTB = pp >= tbTarget - 1 && pp > op;
    const opponentCanWinTB = op >= tbTarget - 1 && op > pp;

    isPlayerSetPoint = !isMatchTiebreak && playerCanWinTB;
    isOpponentSetPoint = !isMatchTiebreak && opponentCanWinTB;

    isPlayerMatchPoint =
      (isMatchTiebreak && playerCanWinTB) ||
      (!isMatchTiebreak && playerCanWinTB && playerSets + 1 >= setsToWin);
    isOpponentMatchPoint =
      (isMatchTiebreak && opponentCanWinTB) ||
      (!isMatchTiebreak && opponentCanWinTB && opponentSets + 1 >= setsToWin);

    isHighLeverage =
      isPlayerSetPoint ||
      isOpponentSetPoint ||
      isPlayerMatchPoint ||
      isOpponentMatchPoint ||
      (pp >= 4 && op >= 4);
  }

  let primaryTag: PressureFlags['primaryTag'] = null;
  if (isPlayerMatchPoint || isOpponentMatchPoint) {
    primaryTag = 'MATCH_POINT';
  } else if (isPlayerSetPoint || isOpponentSetPoint) {
    primaryTag = 'SET_POINT';
  } else if (isBreakPointForPlayer) {
    primaryTag = 'BREAK_POINT';
  } else if (isBreakPointAgainstPlayer) {
    primaryTag = 'BREAK_POINT_AGAINST';
  } else if (isNoAdDecidingPoint) {
    primaryTag = 'NO_AD_DECIDING';
  }

  return {
    isBreakPointForPlayer,
    isBreakPointAgainstPlayer,
    isNoAdDecidingPoint,
    isPlayerSetPoint,
    isOpponentSetPoint,
    isPlayerMatchPoint,
    isOpponentMatchPoint,
    isHighLeverage,
    primaryTag,
  };
}

export function replayMatchTimeline(
  match: AnalyticsMatch,
  sets: readonly AnalyticsSet[],
  games: readonly AnalyticsGame[],
  points: readonly AnalyticsPoint[],
): MatchTimeline {
  const integrity: DataIntegrityReport = {
    orphanedRecords: 0,
    invalidAces: 0,
    invalidDoubleFaults: 0,
    anomalies: 0,
    invalidTimestamps: 0,
    warnings: [],
  };

  const scoringFormat = match.scoringFormat === 'no-ad' ? 'no-ad' : 'ad';
  const thirdSetFormat =
    match.thirdSetFormat === '10-point-match-tiebreak'
      ? '10-point-match-tiebreak'
      : 'full-set';
  const tiebreakProcedure = match.tiebreakProcedure ?? 'standard';
  const targetGames =
    typeof match.targetGames === 'number' &&
    Number.isFinite(match.targetGames) &&
    match.targetGames > 0
      ? match.targetGames
      : parseTargetGames(match.format ?? '');
  const setsToWin = getSetsToWin(match.format ?? '');

  // 1. Filter & deduplicate sets
  const seenSetIds = new Set<string>();
  const validSets: AnalyticsSet[] = [];
  for (const s of sets) {
    if (s.matchId !== match.id) {
      integrity.orphanedRecords++;
      continue;
    }
    if (seenSetIds.has(s.id)) {
      integrity.anomalies++;
      continue;
    }
    seenSetIds.add(s.id);
    const setNum = sanitizeNonNegativeInt(s.setNumber, 1);
    if (!setNum.valid) integrity.anomalies++;
    validSets.push(s);
  }

  validSets.sort(
    (a, b) =>
      sanitizeNonNegativeInt(a.setNumber, 1).value -
        sanitizeNonNegativeInt(b.setNumber, 1).value || a.id.localeCompare(b.id),
  );
  const setMap = new Map<string, AnalyticsSet>(validSets.map((s) => [s.id, s]));

  // 2. Filter & deduplicate games
  const seenGameIds = new Set<string>();
  const validGames: AnalyticsGame[] = [];
  for (const g of games) {
    if (g.matchId !== match.id || !setMap.has(g.setId)) {
      integrity.orphanedRecords++;
      continue;
    }
    if (seenGameIds.has(g.id)) {
      integrity.anomalies++;
      continue;
    }
    seenGameIds.add(g.id);
    const gameNum = sanitizeNonNegativeInt(g.gameNumber, 1);
    if (!gameNum.valid) integrity.anomalies++;
    validGames.push(g);
  }

  validGames.sort((a, b) => {
    const sa = sanitizeNonNegativeInt(setMap.get(a.setId)?.setNumber, 1).value;
    const sb = sanitizeNonNegativeInt(setMap.get(b.setId)?.setNumber, 1).value;
    return (
      sa - sb ||
      sanitizeNonNegativeInt(a.gameNumber, 1).value -
        sanitizeNonNegativeInt(b.gameNumber, 1).value ||
      a.id.localeCompare(b.id)
    );
  });
  const gameMap = new Map<string, AnalyticsGame>(validGames.map((g) => [g.id, g]));

  // 3. Filter, deduplicate & sort points deterministically
  interface PreparedPoint {
    raw: AnalyticsPoint;
    setNumber: number;
    gameNumber: number;
    pointNumber: number;
    validTimestampMs: number | null;
  }

  const seenPointIds = new Set<string>();
  const preparedPoints: PreparedPoint[] = [];
  for (const pt of points) {
    if (pt.matchId !== match.id || !gameMap.has(pt.gameId)) {
      integrity.orphanedRecords++;
      continue;
    }
    if (seenPointIds.has(pt.id)) {
      integrity.anomalies++;
      continue;
    }
    seenPointIds.add(pt.id);

    const parentGame = gameMap.get(pt.gameId)!;
    const parentSet = setMap.get(parentGame.setId)!;
    const ptNum = sanitizeNonNegativeInt(pt.pointNumber, 1);
    if (!ptNum.valid) integrity.anomalies++;

    const tsMs = parseValidTimestampMs(pt.timestamp);
    if (tsMs === null) integrity.invalidTimestamps++;

    preparedPoints.push({
      raw: pt,
      setNumber: sanitizeNonNegativeInt(parentSet.setNumber, 1).value,
      gameNumber: sanitizeNonNegativeInt(parentGame.gameNumber, 1).value,
      pointNumber: ptNum.value,
      validTimestampMs: tsMs,
    });
  }

  preparedPoints.sort((a, b) => {
    if (a.setNumber !== b.setNumber) return a.setNumber - b.setNumber;
    if (a.gameNumber !== b.gameNumber) return a.gameNumber - b.gameNumber;
    if (a.pointNumber !== b.pointNumber) return a.pointNumber - b.pointNumber;
    const ta = a.validTimestampMs ?? Number.POSITIVE_INFINITY;
    const tb = b.validTimestampMs ?? Number.POSITIVE_INFINITY;
    if (ta !== tb) return ta - tb;
    return a.raw.id.localeCompare(b.raw.id);
  });

  const gamesBySet = new Map<string, AnalyticsGame[]>();
  for (const s of validSets) {
    gamesBySet.set(s.id, []);
  }
  for (const g of validGames) {
    gamesBySet.get(g.setId)?.push(g);
  }

  const pointsByGame = new Map<string, PreparedPoint[]>();
  for (const pp of preparedPoints) {
    const list = pointsByGame.get(pp.raw.gameId);
    if (list) list.push(pp);
    else pointsByGame.set(pp.raw.gameId, [pp]);
  }

  // 4. Score-state replay
  const timelinePoints: TimelinePointRow[] = [];
  const replayedGames: ReplayedGame[] = [];
  const setBoundaries: SetBoundaryMarker[] = [];

  let playerSets = 0;
  let opponentSets = 0;
  let cumulativePlayerPoints = 0;
  let cumulativeOpponentPoints = 0;
  let firstValidTs: number | null = null;
  let lastValidTs: number | null = null;

  for (const set of validSets) {
    const setNumber = sanitizeNonNegativeInt(set.setNumber, 1).value;
    const setStartIndex = timelinePoints.length;
    const setGames = gamesBySet.get(set.id) ?? [];
    const setWinner: PlayerSide | null = isValidSide(set.winner) ? set.winner : null;

    let playerGames = 0;
    let opponentGames = 0;

    for (let gIdx = 0; gIdx < setGames.length; gIdx++) {
      const game = setGames[gIdx];
      const isMatchTiebreak = resolveIsMatchTiebreak(game, set);
      const isTiebreak = Boolean(game.isTiebreak || isMatchTiebreak);
      const tbTarget =
        typeof game.tiebreakTargetPoints === 'number' &&
        Number.isFinite(game.tiebreakTargetPoints) &&
        game.tiebreakTargetPoints > 0
          ? game.tiebreakTargetPoints
          : isMatchTiebreak
            ? 10
            : 7;

      const gamePreparedPoints = pointsByGame.get(game.id) ?? [];

      let startingServer: PlayerSide;
      if (isValidSide(game.server)) {
        startingServer = game.server;
      } else if (gamePreparedPoints[0] && isValidSide(gamePreparedPoints[0].raw.server)) {
        startingServer = gamePreparedPoints[0].raw.server;
        integrity.anomalies++;
      } else {
        startingServer = isValidSide(match.firstServer) ? match.firstServer : 'PLAYER';
        integrity.anomalies++;
      }

      const gameWinner: PlayerSide | null = isValidSide(game.winner) ? game.winner : null;
      const isLastGameInSet = gIdx === setGames.length - 1;

      let pp = 0;
      let op = 0;
      let hadBreakPointForPlayer = false;
      let hadBreakPointAgainstPlayer = false;
      let playerLedServeOrReturn = false;
      let playerTrailedServing = false;
      const gameTimelineRows: TimelinePointRow[] = [];

      for (let pIdx = 0; pIdx < gamePreparedPoints.length; pIdx++) {
        const prepared = gamePreparedPoints[pIdx];
        const pt = prepared.raw;

        if (!isValidSide(pt.winner)) {
          integrity.anomalies++;
          continue;
        }

        let pointServer: PlayerSide;
        if (isValidSide(pt.server)) {
          pointServer = pt.server;
        } else {
          pointServer = isTiebreak
            ? tiebreakServerForPoint(pp + op, startingServer)
            : startingServer;
          integrity.anomalies++;
        }

        const formatted = formatPrePointScore(
          pp,
          op,
          isTiebreak,
          scoringFormat,
          pointServer,
        );

        const pressure = computePrePointPressureFlags({
          pp,
          op,
          playerGames,
          opponentGames,
          playerSets,
          opponentSets,
          server: pointServer,
          isTiebreak,
          isMatchTiebreak,
          tbTarget,
          scoringFormat,
          targetGames,
          setsToWin,
          isDeuce: formatted.isDeuce,
        });

        if (pressure.isBreakPointForPlayer) hadBreakPointForPlayer = true;
        if (pressure.isBreakPointAgainstPlayer) hadBreakPointAgainstPlayer = true;

        if (!isTiebreak && !isMatchTiebreak) {
          if (startingServer === 'PLAYER') {
            if ((pp === 2 && op === 0) || (pp === 3 && (op === 0 || op === 1))) {
              playerLedServeOrReturn = true;
            }
            if ((pp === 0 && (op === 2 || op === 3)) || (pp === 1 && op === 3)) {
              playerTrailedServing = true;
            }
          } else {
            if ((op === 2 && pp === 0) || (op === 3 && (pp === 0 || pp === 1))) {
              playerLedServeOrReturn = true;
            }
          }
        }

        const clsResult = resolvePointClassification(
          pt.classification,
          pointServer,
          pt.winner,
        );
        if (clsResult.invalidAce) integrity.invalidAces++;
        if (clsResult.invalidDoubleFault) integrity.invalidDoubleFaults++;
        if (clsResult.anomaly) integrity.anomalies++;

        const isWinnerClass =
          (pt.winner === 'PLAYER' && clsResult.normalized === 'WINNER') ||
          (pt.winner === 'OPPONENT' &&
            (clsResult.normalized === 'WINNER' ||
              clsResult.normalized === 'OPPONENT_WINNER'));

        const shotTypeRaw =
          typeof pt.shotType === 'string' && pt.shotType.trim()
            ? pt.shotType.trim()
            : null;
        const normalizedShotType = isWinnerClass
          ? normalizeShotType(pt.shotType)
          : null;

        if (pt.winner === 'PLAYER') cumulativePlayerPoints++;
        else cumulativeOpponentPoints++;

        if (prepared.validTimestampMs !== null) {
          if (firstValidTs === null || prepared.validTimestampMs < firstValidTs) {
            firstValidTs = prepared.validTimestampMs;
          }
          if (lastValidTs === null || prepared.validTimestampMs > lastValidTs) {
            lastValidTs = prepared.validTimestampMs;
          }
        }

        const isLastPointInGame = pIdx === gamePreparedPoints.length - 1;
        const gameEndedAfterPoint = isLastPointInGame && gameWinner !== null;
        const setEndedAfterPoint =
          gameEndedAfterPoint && isLastGameInSet && setWinner !== null;

        const cleanNote = sanitizeNoteText(pt.note);

        const row: TimelinePointRow = {
          pointIndex: timelinePoints.length,
          id: pt.id,
          gameId: game.id,
          setId: set.id,
          setNumber,
          gameNumber: prepared.gameNumber,
          pointNumber: prepared.pointNumber,
          server: pointServer,
          winner: pt.winner,
          isTiebreak,
          isMatchTiebreak,
          prePointScore: {
            playerPoints: pp,
            opponentPoints: op,
            playerGames,
            opponentGames,
            playerSets,
            opponentSets,
            isDeuce: formatted.isDeuce,
            advantage: formatted.advantage,
            displayScore: formatted.displayScore,
          },
          pressure,
          classificationRaw: typeof pt.classification === 'string' ? pt.classification : '',
          normalizedClassification: clsResult.normalized,
          classificationValid: clsResult.valid,
          shotTypeRaw,
          normalizedShotType,
          flags: parsePointFlags(pt.flags),
          note: cleanNote || null,
          timestamp: typeof pt.timestamp === 'string' ? pt.timestamp : '',
          validTimestampMs: prepared.validTimestampMs,
          cumulativePlayerPoints,
          cumulativeOpponentPoints,
          cumulativePointDiff: cumulativePlayerPoints - cumulativeOpponentPoints,
          gameEndedAfterPoint,
          gameWinner: gameEndedAfterPoint ? gameWinner : null,
          setEndedAfterPoint,
          setWinner: setEndedAfterPoint ? setWinner : null,
        };

        timelinePoints.push(row);
        gameTimelineRows.push(row);

        if (pt.winner === 'PLAYER') pp++;
        else op++;
      }

      // Check post-point reached leads in case the final point of the game brought score to 40-0/40-15/30-0?
      // Note: reaching 40-0 before winning means 40-0 was pre-point of the winning point; checking after 30-0 -> 40-0 if game ended? Wait: a standard game needs >=4 pts so 30-0 can never win a game, and 40-0/40-15 can never win a game without another point played!
      replayedGames.push({
        game,
        setNumber,
        isTiebreak,
        isMatchTiebreak,
        startingServer,
        winner: gameWinner,
        points: gameTimelineRows,
        hadBreakPointForPlayer,
        hadBreakPointAgainstPlayer,
        playerLedServeOrReturn,
        playerTrailedServing,
      });

      if (!isMatchTiebreak) {
        if (gameWinner === 'PLAYER') playerGames++;
        else if (gameWinner === 'OPPONENT') opponentGames++;
      }
    }

    if (timelinePoints.length > setStartIndex) {
      setBoundaries.push({
        setNumber,
        startPointIndex: setStartIndex,
        endPointIndex: timelinePoints.length - 1,
        pointCount: timelinePoints.length - setStartIndex,
        winner: setWinner,
      });
    }

    if (setWinner === 'PLAYER') playerSets++;
    else if (setWinner === 'OPPONENT') opponentSets++;
  }

  if (integrity.orphanedRecords > 0) {
    integrity.warnings.push(
      `Excluded ${integrity.orphanedRecords} orphaned record(s) missing parent links.`,
    );
  }
  if (integrity.invalidAces > 0) {
    integrity.warnings.push(
      `Excluded ${integrity.invalidAces} invalid Ace record(s) where winner did not match server.`,
    );
  }
  if (integrity.invalidDoubleFaults > 0) {
    integrity.warnings.push(
      `Excluded ${integrity.invalidDoubleFaults} invalid Double Fault record(s) where server won the point.`,
    );
  }
  if (integrity.invalidTimestamps > 0) {
    integrity.warnings.push(
      `${integrity.invalidTimestamps} point(s) had missing or unparseable timestamps.`,
    );
  }
  if (integrity.anomalies > 0) {
    integrity.warnings.push(
      `Sanitized ${integrity.anomalies} data anomaly record(s) during replay.`,
    );
  }

  const spanFromFirstToLastPointMs =
    firstValidTs !== null && lastValidTs !== null && lastValidTs >= firstValidTs
      ? lastValidTs - firstValidTs
      : null;

  return {
    matchId: match.id,
    scoringFormat,
    thirdSetFormat,
    tiebreakProcedure,
    targetGames,
    setsToWin,
    sets: validSets,
    games: replayedGames,
    points: timelinePoints,
    setBoundaries,
    integrity,
    spanFromFirstToLastPointMs,
  };
}
