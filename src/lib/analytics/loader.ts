import { db } from '@/lib/db';
import { normalizeMatchStatus } from './rules';
import type {
  AnalyticsGame,
  AnalyticsMatch,
  AnalyticsNote,
  AnalyticsPoint,
  AnalyticsSet,
  MatchBundle,
  MatchStatusFilter,
} from './types';

import { isValidMatchId } from './matchId';

export { isValidMatchId } from './matchId';

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function boundedText(value: unknown, limit: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  return Array.from(value).filter((character) => {
    const code = character.charCodeAt(0);
    return code === 9 || code === 10 || (code >= 32 && code !== 127);
  }).join('').trim().slice(0, limit);
}

function member<T extends string>(value: unknown, choices: readonly T[]): T | undefined {
  return choices.find((choice) => choice === value);
}

function boundedInteger(value: unknown, minimum: number): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= 10_000
    ? value
    : undefined;
}

function side(value: unknown) {
  return member(value, ['PLAYER', 'OPPONENT'] as const);
}

function readMatch(value: unknown): AnalyticsMatch | null {
  const row = asRecord(value);
  if (!row || !isValidMatchId(row.id)) return null;
  return {
    id: row.id,
    playerName: boundedText(row.playerName, 120) ?? '',
    opponentName: boundedText(row.opponentName, 120) ?? '',
    date: boundedText(row.date, 64) ?? '',
    surface: boundedText(row.surface, 120) ?? '',
    format: boundedText(row.format, 120) ?? '',
    status: boundedText(row.status, 32) ?? '',
    winner: side(row.winner),
    completionReason: member(boundedText(row.completionReason, 32)?.toUpperCase(),
      ['COMPLETED', 'PLAYER_FORFEIT', 'OPPONENT_FORFEIT', 'CANCEL'] as const),
    firstServer: side(row.firstServer),
    tiebreakProcedure: member(row.tiebreakProcedure, ['standard', 'coman', 'manual'] as const),
    thirdSetFormat: member(row.thirdSetFormat, ['full-set', '10-point-match-tiebreak'] as const),
    scoringFormat: member(row.scoringFormat, ['ad', 'no-ad'] as const),
    targetGames: boundedInteger(row.targetGames, 1),
  };
}

function readSet(value: unknown): AnalyticsSet | null {
  const row = asRecord(value);
  if (!row || !isValidMatchId(row.id) || !isValidMatchId(row.matchId)) return null;
  const setNumber = boundedInteger(row.setNumber, 1);
  if (setNumber === undefined) return null;
  return {
    id: row.id, matchId: row.matchId, setNumber,
    playerGames: boundedInteger(row.playerGames, 0) ?? 0,
    opponentGames: boundedInteger(row.opponentGames, 0) ?? 0,
    tiebreak: row.tiebreak === true, winner: side(row.winner),
  };
}

function readGame(value: unknown): AnalyticsGame | null {
  const row = asRecord(value);
  if (!row || !isValidMatchId(row.id) || !isValidMatchId(row.matchId) || !isValidMatchId(row.setId)) return null;
  const gameNumber = boundedInteger(row.gameNumber, 1);
  const server = side(row.server);
  if (gameNumber === undefined || !server) return null;
  return {
    id: row.id, matchId: row.matchId, setId: row.setId, gameNumber, server,
    isTiebreak: row.isTiebreak === true,
    isMatchTiebreak: typeof row.isMatchTiebreak === 'boolean' ? row.isMatchTiebreak : undefined,
    tiebreakTargetPoints: boundedInteger(row.tiebreakTargetPoints, 1),
    winner: side(row.winner),
  };
}

function readPoint(value: unknown): AnalyticsPoint | null {
  const row = asRecord(value);
  if (!row || !isValidMatchId(row.id) || !isValidMatchId(row.matchId) || !isValidMatchId(row.gameId)) return null;
  const pointNumber = boundedInteger(row.pointNumber, 1);
  const winner = side(row.winner);
  if (pointNumber === undefined || !winner) return null;
  return {
    id: row.id, matchId: row.matchId, gameId: row.gameId, pointNumber, winner,
    server: side(row.server),
    classification: boundedText(row.classification, 64) ?? '',
    shotType: boundedText(row.shotType, 64),
    note: boundedText(row.note, 4_000),
    flags: boundedText(row.flags, 1_024),
    isCritical: row.isCritical === 1 ? 1 : 0,
    timestamp: boundedText(row.timestamp, 64) ?? '',
  };
}

function readNote(value: unknown): AnalyticsNote | null {
  const row = asRecord(value);
  if (!row || !isValidMatchId(row.id) || !isValidMatchId(row.matchId)) return null;
  const scope = member(row.scope, ['MATCH', 'GAME', 'POINT'] as const);
  const text = boundedText(row.text, 4_000);
  const scopeRefId = isValidMatchId(row.scopeRefId) ? row.scopeRefId : undefined;
  if (!scope || !text || (scope !== 'MATCH' && !scopeRefId)) return null;
  return { id: row.id, matchId: row.matchId, scope, scopeRefId, text, createdAt: boundedText(row.createdAt, 64) ?? '' };
}

function readRows<T>(rows: readonly unknown[], read: (row: unknown) => T | null): T[] {
  return rows.flatMap((row) => {
    const converted = read(row);
    return converted === null ? [] : [converted];
  });
}

function groupByMatchId<T extends { matchId: string }>(
  rows: readonly T[],
): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const bucket = map.get(row.matchId);
    if (bucket) bucket.push(row);
    else map.set(row.matchId, [row]);
  }
  return map;
}

export async function loadAllMatchBundles(options?: {
  statusFilter?: MatchStatusFilter;
}): Promise<MatchBundle[]> {
  return db.transaction('r', [db.matches, db.sets, db.games, db.points, db.notes], () =>
    readAllMatchBundles(options),
  );
}

async function readAllMatchBundles(options?: {
  statusFilter?: MatchStatusFilter;
}): Promise<MatchBundle[]> {
  const matches = readRows(await db.matches.toArray(), readMatch)
    .filter((match) => options?.statusFilter !== 'COMPLETED_ONLY' ||
      (normalizeMatchStatus(match.status) === 'COMPLETED' && match.completionReason !== 'CANCEL'))
    .sort((first, second) => second.date.localeCompare(first.date) || first.id.localeCompare(second.id));

  if (matches.length === 0) return [];

  const matchIds = matches.map((m) => m.id);

  const [sets, games, rawPoints, notes] = await Promise.all([
    db.sets.where('matchId').anyOf(matchIds).toArray(),
    db.games.where('matchId').anyOf(matchIds).toArray(),
    db.points.where('matchId').anyOf(matchIds).toArray(),
    db.notes.where('matchId').anyOf(matchIds).toArray(),
  ]);

  const setsByMatch = groupByMatchId(readRows(sets, readSet));
  const gamesByMatch = groupByMatchId(readRows(games, readGame));
  const pointsByMatch = groupByMatchId(readRows(rawPoints, readPoint));
  const notesByMatch = groupByMatchId(readRows(notes, readNote));
  const rawCounts = new Map<string, number>();
  for (const row of [...sets, ...games, ...rawPoints, ...notes]) {
    const matchId = asRecord(row)?.matchId;
    if (isValidMatchId(matchId)) rawCounts.set(matchId, (rawCounts.get(matchId) ?? 0) + 1);
  }

  return matches.map((match) => {
    const cleanSets = setsByMatch.get(match.id) ?? [];
    const cleanGames = gamesByMatch.get(match.id) ?? [];
    const cleanPoints = pointsByMatch.get(match.id) ?? [];
    const cleanNotes = notesByMatch.get(match.id) ?? [];
    const accepted = cleanSets.length + cleanGames.length + cleanPoints.length + cleanNotes.length;
    return {
      match, sets: cleanSets, games: cleanGames, points: cleanPoints, notes: cleanNotes,
      rejectedRecords: (rawCounts.get(match.id) ?? 0) - accepted,
    };
  });
}

export async function loadMatchBundleById(
  matchId: string,
): Promise<MatchBundle | null> {
  if (!isValidMatchId(matchId)) return null;

  return db.transaction('r', [db.matches, db.sets, db.games, db.points, db.notes], () =>
    readMatchBundleById(matchId),
  );
}

async function readMatchBundleById(matchId: string): Promise<MatchBundle | null> {
  const match = readMatch(await db.matches.get(matchId));
  if (!match) return null;

  const [sets, games, rawPoints, notes] = await Promise.all([
    db.sets.where('matchId').anyOf([matchId]).toArray(),
    db.games.where('matchId').anyOf([matchId]).toArray(),
    db.points.where('matchId').anyOf([matchId]).toArray(),
    db.notes.where('matchId').anyOf([matchId]).toArray(),
  ]);

  const cleanSets = readRows(sets, readSet);
  const cleanGames = readRows(games, readGame);
  const cleanPoints = readRows(rawPoints, readPoint);
  const cleanNotes = readRows(notes, readNote);
  return {
    match, sets: cleanSets, games: cleanGames, points: cleanPoints, notes: cleanNotes,
    rejectedRecords:
      sets.length + games.length + rawPoints.length + notes.length -
      cleanSets.length - cleanGames.length - cleanPoints.length - cleanNotes.length,
  };
}
