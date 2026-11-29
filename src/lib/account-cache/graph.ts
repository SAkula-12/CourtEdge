import type { DBGame, DBMatch, DBNote, DBPoint, DBSet } from '../db';

export interface MatchSnapshot {
  match: DBMatch;
  sets: DBSet[];
  games: DBGame[];
  points: Omit<DBPoint, 'undo'>[];
  notes: DBNote[];
}
export interface RemoteMatch { matchId: string; revision: number; snapshot: MatchSnapshot }
export interface PendingChange {
  operationId: string;
  expectedRevision: number;
  digest: string;
  snapshot: MatchSnapshot;
}
export interface SyncState {
  id: string;
  revision: number;
  digest: string | null;
  pending?: PendingChange;
  conflict?: RemoteMatch;
}

export function isUuid(input: unknown): input is string {
  return typeof input === 'string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(input);
}

type Row = Record<string, unknown>;
const fields = (input: unknown, allowed: string): input is Row =>
  !!input && typeof input === 'object' && !Array.isArray(input) &&
  Object.keys(input).every(key => allowed.split(' ').includes(key));
const member = (input: unknown, options: string) => typeof input === 'string' && options.split(' ').includes(input);
const count = (input: unknown, min = 0) => typeof input === 'number' && Number.isSafeInteger(input) && input >= min && input <= 10000;
const side = (input: unknown) => member(input, 'PLAYER OPPONENT');
const shortText = (input: unknown, max: number) => typeof input === 'string' && input.trim().length > 0 &&
  input.length <= max && Array.from(input).every(c => [9, 10, 13].includes(c.charCodeAt(0)) || (c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127));
const isoTime = (v: unknown) => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v) && Number.isFinite(Date.parse(v));

function validFlags(value: unknown): boolean {
  if (value === undefined) return true;
  if (typeof value !== 'string' || value.length > 100) return false;
  try {
    const flags: unknown = JSON.parse(value);
    return Array.isArray(flags) && flags.length <= 4 && new Set(flags).size === flags.length &&
      flags.every(flag => member(flag, 'IMPORTANT CRITICAL WORTH_REVIEWING SYSTEM_DETECTED'));
  } catch { return false; }
}

function validMatch(value: unknown, id: string): boolean {
  if (!fields(value, 'id playerName opponentName date surface format status winner completionReason firstServer synced tiebreakProcedure thirdSetFormat scoringFormat targetGames')) return false;
  return value.id === id && value.playerName === 'Player' && value.opponentName === 'Opponent' &&
    isoTime(value.date) && (value.format === '' || shortText(value.format, 64)) && (value.surface === '' || shortText(value.surface, 64)) &&
    member(value.status, 'IN_PROGRESS COMPLETED ABANDONED SUSPENDED') && side(value.firstServer) &&
    (value.winner === undefined || side(value.winner)) && value.synced === 0 &&
    (value.completionReason === undefined || member(value.completionReason, 'COMPLETED PLAYER_FORFEIT OPPONENT_FORFEIT CANCEL')) &&
    (value.scoringFormat === undefined || member(value.scoringFormat, 'ad no-ad')) &&
    (value.tiebreakProcedure === undefined || member(value.tiebreakProcedure, 'standard coman manual')) &&
    (value.thirdSetFormat === undefined || member(value.thirdSetFormat, 'full-set 10-point-match-tiebreak')) &&
    (value.targetGames === undefined || count(value.targetGames, 1));
}

function children(value: unknown, matchId: string, allowed: string, limit: number, validate: (row: Row) => boolean): Set<string> | null {
  if (!Array.isArray(value) || value.length > limit) return null;
  const ids = new Set<string>();
  for (const row of value) {
    if (!fields(row, 'id matchId ' + allowed) || !isUuid(row.id) || ids.has(row.id) ||
        row.matchId !== matchId || !validate(row)) return null;
    ids.add(row.id);
  }
  return ids;
}

export function isCloudSnapshot(value: unknown, matchId: string): value is MatchSnapshot {
  if (!isUuid(matchId) || !fields(value, 'match sets games points notes') || !validMatch(value.match, matchId)) return false;
  const sets = children(value.sets, matchId, 'setNumber playerGames opponentGames tiebreak winner', 20, row =>
    count(row.setNumber, 1) && count(row.playerGames) && count(row.opponentGames) && typeof row.tiebreak === 'boolean' &&
    (row.winner === undefined || side(row.winner)));
  if (!sets?.size) return false;
  const games = children(value.games, matchId, 'setId gameNumber server winner isTiebreak isMatchTiebreak tiebreakTargetPoints', 300, row =>
    isUuid(row.setId) && sets.has(row.setId) && count(row.gameNumber, 1) && side(row.server) &&
    (row.winner === undefined || side(row.winner)) && typeof row.isTiebreak === 'boolean' &&
    (row.isMatchTiebreak === undefined || typeof row.isMatchTiebreak === 'boolean') &&
    (row.tiebreakTargetPoints === undefined || count(row.tiebreakTargetPoints, 1)));
  if (!games?.size) return false;
  const points = children(value.points, matchId, 'gameId pointNumber server winner classification shotType note flags isCritical timestamp', 3000, row =>
    isUuid(row.gameId) && games.has(row.gameId) && count(row.pointNumber, 1) && side(row.server) && side(row.winner) &&
    member(row.classification, 'ACE WINNER FORCED_ERROR UNFORCED_ERROR DOUBLE_FAULT OPPONENT_WINNER OPPONENT_FORCED_ERROR') &&
    (row.shotType === undefined || shortText(row.shotType, 64)) && (row.note === undefined || shortText(row.note, 4000)) &&
    validFlags(row.flags) && [0, 1].includes(Number.isInteger(row.isCritical) ? Number(row.isCritical) : -1) && isoTime(row.timestamp));
  if (!points) return false;
  return children(value.notes, matchId, 'scope scopeRefId text createdAt', 300, row =>
    shortText(row.text, 4000) && isoTime(row.createdAt) && (
      (row.scope === 'MATCH' && row.scopeRefId === undefined) ||
      (row.scope === 'GAME' && isUuid(row.scopeRefId) && games.has(row.scopeRefId)) ||
      (row.scope === 'POINT' && isUuid(row.scopeRefId) && points.has(row.scopeRefId)))) !== null;
}

export function isRemoteMatch(value: unknown): value is RemoteMatch {
  return fields(value, 'matchId revision snapshot') && isUuid(value.matchId) && typeof value.revision === 'number' &&
    Number.isSafeInteger(value.revision) && value.revision > 0 && isCloudSnapshot(value.snapshot, value.matchId);
}

export function projectSnapshot(match: DBMatch, sets: DBSet[], games: DBGame[], points: DBPoint[], notes: DBNote[]): MatchSnapshot {
  return {
    match: { ...match, playerName: 'Player', opponentName: 'Opponent', synced: 0 }, sets, games,
    points: points.map(point => {
      const projected = { ...point };
      delete projected.undo;
      return projected;
    }), notes,
  };
}

export async function snapshotDigest(snapshot: MatchSnapshot): Promise<string> {
  const byId = <T extends { id: string }>(rows: T[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id));
  const sorted = { ...snapshot, sets: byId(snapshot.sets), games: byId(snapshot.games), points: byId(snapshot.points), notes: byId(snapshot.notes) };
  const canonical = JSON.stringify(sorted, (_key, value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) : value);
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical)));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}
