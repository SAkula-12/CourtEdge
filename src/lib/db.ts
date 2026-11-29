import Dexie, { type EntityTable } from 'dexie';
import type { UndoSnapshot } from '@/stores/matchStore';
import { privateRows } from './account-cache/encryption';
import { isCourtPath } from './account-cache/paths';
import type { SyncState } from './account-cache/graph';

// Flat DB-friendly interfaces (no nested arrays — relations are by foreign key)

export interface DBMatch {
  id: string;
  playerName: string;
  opponentName: string;
  date: string;           // ISO string for IndexedDB compatibility
  surface: string;
  format: 'BEST_OF_1' | 'BEST_OF_3' | 'BEST_OF_5';
  status: 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED' | 'SUSPENDED';
  winner?: 'PLAYER' | 'OPPONENT';
  completionReason?: 'COMPLETED' | 'PLAYER_FORFEIT' | 'OPPONENT_FORFEIT' | 'CANCEL';
  firstServer: 'PLAYER' | 'OPPONENT';
  synced: 0 | 1;          // 0 = pending, 1 = synced (indexable number)
  // Tournament-grade scoring settings (v3)
  tiebreakProcedure?: 'standard' | 'coman' | 'manual';
  thirdSetFormat?: 'full-set' | '10-point-match-tiebreak';
  scoringFormat?: 'ad' | 'no-ad';
  targetGames?: number;
}

export interface DBSet {
  id: string;
  matchId: string;
  setNumber: number;
  playerGames: number;
  opponentGames: number;
  tiebreak: boolean;
  winner?: 'PLAYER' | 'OPPONENT';
}

export interface DBGame {
  id: string;
  setId: string;
  matchId: string;
  gameNumber: number;
  server: 'PLAYER' | 'OPPONENT';
  winner?: 'PLAYER' | 'OPPONENT';
  isTiebreak: boolean;
  isMatchTiebreak?: boolean;
  tiebreakTargetPoints?: number;
}

export interface DBPoint {
  id: string;
  gameId: string;
  matchId: string;
  pointNumber: number;
  server: 'PLAYER' | 'OPPONENT';
  winner: 'PLAYER' | 'OPPONENT';
  classification: string;   // PointClassification enum value
  shotType?: string;
  note?: string;
  flags?: string;            // JSON-serialised CriticalPointFlagType[] for simple storage
  isCritical: 0 | 1;
  timestamp: string;
  undo?: UndoSnapshot;
}

/** Game / Match-level notes (Section 16) */
export interface DBNote {
  id: string;
  matchId: string;
  scope: 'POINT' | 'GAME' | 'MATCH';
  scopeRefId?: string;     // gameId or pointId depending on scope
  text: string;
  createdAt: string;
}

export class CourtEdgeDB extends Dexie {
  matches!: EntityTable<DBMatch, 'id'>;
  sets!: EntityTable<DBSet, 'id'>;
  games!: EntityTable<DBGame, 'id'>;
  points!: EntityTable<DBPoint, 'id'>;
  notes!: EntityTable<DBNote, 'id'>;
  syncState!: EntityTable<SyncState, 'id'>;
  cacheStatus!: EntityTable<{ id: string; dirty: boolean }, 'id'>;

  constructor(account?: { id: string; key: CryptoKey }) {
    super(account ? accountCacheName(account.id) : 'CourtEdgeDB');

    this.version(1).stores({
      matches: 'id, status, synced, date',
      sets:    'id, matchId, setNumber',
      games:   'id, setId, matchId, gameNumber',
      points:  'id, gameId, matchId, pointNumber, isCritical',
    });

    // v2: add notes table, add flags column to points
    this.version(2).stores({
      matches: 'id, status, synced, date',
      sets:    'id, matchId, setNumber',
      games:   'id, setId, matchId, gameNumber',
      points:  'id, gameId, matchId, pointNumber, isCritical',
      notes:   'id, matchId, scope, scopeRefId',
    });
    if (account) {
      this.version(3).stores({ syncState: 'id', cacheStatus: 'id' });
      this.use(privateRows(account.id, account.key));
    }
  }
}

export function accountCacheName(id: string): string {
  if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id)) throw new Error('Invalid account identifier.');
  return 'CourtEdgeAccount-' + id;
}

export const privateDocument = typeof window !== 'undefined' && isCourtPath(window.location.pathname);
export let db = new CourtEdgeDB();
if (privateDocument) db.close();

// A document can unlock one identity. Switching accounts requires a fresh page,
// which also discards React state, scoring callbacks and in-memory encryption keys.
export async function openPrivateCourt(id: string, key: CryptoKey): Promise<CourtEdgeDB> {
  if (!privateDocument || !isCourtPath(location.pathname) || db.name !== 'CourtEdgeDB') {
    throw new Error('Open the private court in a fresh page.');
  }
  db = new CourtEdgeDB({ id, key });
  await db.open();
  return db;
}
