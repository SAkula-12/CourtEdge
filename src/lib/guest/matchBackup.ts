import type { DBGame, DBMatch, DBNote, DBPoint, DBSet } from '../db';

export const BACKUP_VERSION = 1;
export const BACKUP_APP = 'CourtEdge';

export interface CourtEdgeBackupData {
  matches: DBMatch[];
  sets: DBSet[];
  games: DBGame[];
  points: DBPoint[];
  notes: DBNote[];
}

export interface CourtEdgeBackup {
  version: typeof BACKUP_VERSION;
  app: typeof BACKUP_APP;
  exportedAt: string;
  data: CourtEdgeBackupData;
}

export interface BackupDbAdapter {
  matches: { toArray(): Promise<DBMatch[]>; bulkPut(items: DBMatch[]): Promise<unknown>; clear(): Promise<unknown> };
  sets: { toArray(): Promise<DBSet[]>; bulkPut(items: DBSet[]): Promise<unknown>; clear(): Promise<unknown> };
  games: { toArray(): Promise<DBGame[]>; bulkPut(items: DBGame[]): Promise<unknown>; clear(): Promise<unknown> };
  points: { toArray(): Promise<DBPoint[]>; bulkPut(items: DBPoint[]): Promise<unknown>; clear(): Promise<unknown> };
  notes: { toArray(): Promise<DBNote[]>; bulkPut(items: DBNote[]): Promise<unknown>; clear(): Promise<unknown> };
  transaction<T>(mode: 'r' | 'rw', tables: unknown[], scope: () => Promise<T>): Promise<T>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function assertRowIds(rows: unknown, label: string, requireMatchId: boolean): void {
  if (!Array.isArray(rows)) throw new Error(`Invalid backup: "${label}" must be an array.`);
  for (const row of rows) {
    if (!isRecord(row) || typeof row.id !== 'string' || !row.id) {
      throw new Error(`Invalid backup: every ${label} item must have a valid string id.`);
    }
    if (requireMatchId && (typeof row.matchId !== 'string' || !row.matchId)) {
      throw new Error(`Invalid backup: every ${label} item must reference a matchId.`);
    }
  }
}

export function serializeCourtEdgeBackup(
  data: CourtEdgeBackupData,
  exportedAt = new Date().toISOString()
): string {
  const sanitizedPoints = data.points.map((point) => {
    const rest = { ...point };
    delete rest.undo;
    return rest;
  });
  const payload: CourtEdgeBackup = {
    version: BACKUP_VERSION,
    app: BACKUP_APP,
    exportedAt,
    data: {
      matches: data.matches,
      sets: data.sets,
      games: data.games,
      points: sanitizedPoints,
      notes: data.notes,
    },
  };
  return JSON.stringify(payload);
}

export function parseCourtEdgeBackup(jsonText: string): CourtEdgeBackup {
  let parsed: unknown;
  const trimmed = jsonText.trim();
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        parsed = JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
      } catch {
        throw new Error('Invalid backup file: could not parse JSON.');
      }
    } else {
      throw new Error('Invalid backup file: could not parse JSON.');
    }
  }
  if (!isRecord(parsed)) throw new Error('Invalid backup file: root must be a JSON object.');
  if (parsed.version !== BACKUP_VERSION) {
    throw new Error(`Unsupported backup version: expected ${BACKUP_VERSION}.`);
  }
  if (parsed.app !== BACKUP_APP) {
    throw new Error('Invalid backup file: unrecognized application signature.');
  }
  if (!isRecord(parsed.data)) {
    throw new Error('Invalid backup file: missing data payload.');
  }

  const { matches, sets, games, points, notes } = parsed.data;
  assertRowIds(matches, 'matches', false);
  assertRowIds(sets, 'sets', true);
  assertRowIds(games, 'games', true);
  assertRowIds(points, 'points', true);
  assertRowIds(notes, 'notes', true);

  return {
    version: BACKUP_VERSION,
    app: BACKUP_APP,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    data: {
      matches: matches as DBMatch[],
      sets: sets as DBSet[],
      games: games as DBGame[],
      points: points as DBPoint[],
      notes: notes as DBNote[],
    },
  };
}

async function resolveDb(database?: BackupDbAdapter): Promise<BackupDbAdapter> {
  if (database) return database;
  const { db } = await import('../db');
  return db as unknown as BackupDbAdapter;
}

export async function exportCourtEdgeBackup(
  database?: BackupDbAdapter,
  now = new Date()
): Promise<{ filename: string; json: string }> {
  const target = await resolveDb(database);
  const data = await target.transaction(
    'r',
    [target.matches, target.sets, target.games, target.points, target.notes],
    async () => {
      const [matches, sets, games, points, notes] = await Promise.all([
        target.matches.toArray(),
        target.sets.toArray(),
        target.games.toArray(),
        target.points.toArray(),
        target.notes.toArray(),
      ]);
      return { matches, sets, games, points, notes };
    }
  );
  const dateTag = now.toISOString().slice(0, 10);
  return {
    filename: `courtedge-match-${dateTag}.json`,
    json: serializeCourtEdgeBackup(data, now.toISOString()),
  };
}

export async function importCourtEdgeBackup(
  jsonText: string,
  database?: BackupDbAdapter
): Promise<{ importedMatches: number; importedPoints: number }> {
  const backup = parseCourtEdgeBackup(jsonText);
  const target = await resolveDb(database);
  const { matches, sets, games, points, notes } = backup.data;

  await target.transaction(
    'rw',
    [target.matches, target.sets, target.games, target.points, target.notes],
    async () => {
      if (matches.length > 0) await target.matches.bulkPut(matches);
      if (sets.length > 0) await target.sets.bulkPut(sets);
      if (games.length > 0) await target.games.bulkPut(games);
      if (points.length > 0) await target.points.bulkPut(points);
      if (notes.length > 0) await target.notes.bulkPut(notes);
    }
  );

  return {
    importedMatches: matches.length,
    importedPoints: points.length,
  };
}

export async function clearLocalMatchData(database?: BackupDbAdapter): Promise<void> {
  const target = await resolveDb(database);
  await target.transaction(
    'rw',
    [target.matches, target.sets, target.games, target.points, target.notes],
    async () => {
      await Promise.all([
        target.matches.clear(),
        target.sets.clear(),
        target.games.clear(),
        target.points.clear(),
        target.notes.clear(),
      ]);
    }
  );
}

export async function countCompletedLocalMatches(database?: BackupDbAdapter): Promise<number> {
  const target = await resolveDb(database);
  const matches = await target.matches.toArray();
  return matches.filter((m) => String(m.status).toUpperCase() === 'COMPLETED').length;
}
