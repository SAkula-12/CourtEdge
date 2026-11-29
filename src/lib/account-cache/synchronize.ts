import Dexie from 'dexie';
import type { CourtEdgeDB } from '../db';
import { isCloudSnapshot, isRemoteMatch, isUuid, projectSnapshot, snapshotDigest } from './graph';
import type { MatchSnapshot, RemoteMatch, SyncState } from './graph';

export class SessionChanged extends Error {}
class InvalidLocalMatch extends Error {}
export interface SyncReport { unresolved: string[]; rejected: string[]; clean: boolean }
const graphTables = (db: CourtEdgeDB) => [db.matches, db.sets, db.games, db.points, db.notes];
const emptyState = (id: string): SyncState => ({ id, revision: 0, digest: null });
const endpoint = '/api/account/sync';

async function readGraph(db: CourtEdgeDB, id: string): Promise<MatchSnapshot | undefined> {
  const [match, sets, games, points, notes] = await Promise.all([
    db.matches.get(id), db.sets.where('matchId').equals(id).toArray(), db.games.where('matchId').equals(id).toArray(),
    db.points.where('matchId').equals(id).toArray(), db.notes.where('matchId').equals(id).toArray(),
  ]);
  return match && projectSnapshot(match, sets, games, points, notes);
}

export async function localSnapshot(db: CourtEdgeDB, id: string): Promise<MatchSnapshot | undefined> {
  return db.transaction('r', graphTables(db), () => readGraph(db, id));
}

async function replaceGraph(db: CourtEdgeDB, remote: RemoteMatch) {
  const id = remote.matchId;
  const snapshot = remote.snapshot;
  for (const table of ['sets', 'games', 'points', 'notes'] as const) {
    const rows = await db[table].bulkGet(snapshot[table].map(row => row.id));
    if (rows.some(row => row && row.matchId !== id)) throw new Error('Invalid match relationship.');
    await db[table].where('matchId').equals(id).delete();
  }
  const local = await db.matches.get(id);
  await db.matches.put(local ? { ...snapshot.match, playerName: local.playerName, opponentName: local.opponentName } : snapshot.match);
  await db.sets.bulkPut(snapshot.sets);
  await db.games.bulkPut(snapshot.games);
  await db.points.bulkPut(snapshot.points);
  await db.notes.bulkPut(snapshot.notes);
}

async function acceptRemote(db: CourtEdgeDB, remote: RemoteMatch, activeId: () => string | null) {
  await db.transaction('rw', [...graphTables(db), db.syncState], async () => {
    const state = await db.syncState.get(remote.matchId) ?? emptyState(remote.matchId);
    if (remote.revision <= state.revision) return;
    const local = await readGraph(db, remote.matchId);
    const incoming = await Dexie.waitFor(snapshotDigest(remote.snapshot));
    const current = local && await Dexie.waitFor(snapshotDigest(local));
    if (incoming === state.pending?.digest || current === incoming) {
      // A committed request may lose its HTTP response. Preserve local edits
      // made during the request and the device's reversible point metadata.
      await db.syncState.put({ id: state.id, revision: remote.revision, digest: incoming });
    } else if (local && (current !== state.digest || state.pending || activeId() === remote.matchId)) {
      await db.syncState.put({ ...state, pending: undefined, conflict: remote });
    } else {
      await replaceGraph(db, remote);
      await db.syncState.put({ id: state.id, revision: remote.revision, digest: incoming });
    }
  });
}

async function prepare(db: CourtEdgeDB, id: string) {
  return db.transaction('rw', [...graphTables(db), db.syncState], async () => {
    const state = await db.syncState.get(id) ?? emptyState(id);
    if (state.conflict || state.pending) return state.pending;
    const snapshot = await readGraph(db, id);
    if (!snapshot || !isCloudSnapshot(snapshot, id)) throw new InvalidLocalMatch();
    const digest = await Dexie.waitFor(snapshotDigest(snapshot));
    if (digest === state.digest) return;
    const pending = { expectedRevision: state.revision, operationId: crypto.randomUUID(), digest, snapshot };
    await db.syncState.put({ ...state, pending });
    return pending;
  });
}

export async function resolveConflict(db: CourtEdgeDB, id: string, useCloud: boolean) {
  await db.transaction('rw', [...graphTables(db), db.syncState], async () => {
    const conflict = (await db.syncState.get(id))?.conflict;
    if (!conflict) return;
    if (useCloud) await replaceGraph(db, conflict);
    await db.syncState.put({ id, revision: conflict.revision, digest: await Dexie.waitFor(snapshotDigest(conflict.snapshot)) });
  });
}

function checkSession(response: Response) {
  if ([401, 403].includes(response.status)) throw new SessionChanged();
}

export async function synchronize(db: CourtEdgeDB, accountId: string, signal: AbortSignal, activeId: () => string | null): Promise<SyncReport> {
  const headers = { 'X-CourtEdge-Account': accountId };
  let cursor: string | null = null;
  do {
    const response: Response = await fetch(cursor ? endpoint + '?cursor=' + encodeURIComponent(cursor) : endpoint,
      { headers, signal, cache: 'no-store', credentials: 'same-origin' });
    checkSession(response);
    if (!response.ok) throw new Error('Cloud history unavailable.');
    const page = await response.json();
    if (!page || !Array.isArray(page.matches) || page.matches.length > 100 ||
        !(page.nextCursor === null || (isUuid(page.nextCursor) && (!cursor || page.nextCursor > cursor)))) {
      throw new Error('Invalid cloud history.');
    }
    for (const remote of page.matches) {
      if (!isRemoteMatch(remote)) throw new Error('Invalid cloud match.');
      signal.throwIfAborted();
      await acceptRemote(db, remote, activeId);
    }
    cursor = page.nextCursor;
  } while (cursor);

  const ids = await db.matches.toCollection().primaryKeys();
  const rejected: string[] = [];
  for (const id of ids) {
    signal.throwIfAborted();
    let pending;
    try { pending = await prepare(db, id); }
    catch (error) {
      if (!(error instanceof InvalidLocalMatch)) throw error;
      rejected.push(id);
      continue;
    }
    if (!pending) continue;
    const { expectedRevision, operationId, snapshot } = pending;
    const response = await fetch(endpoint, {
      method: 'PUT', credentials: 'same-origin', cache: 'no-store', signal,
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ matchId: id, expectedRevision, operationId, snapshot }),
    });
    checkSession(response);
    if (response.status === 409) continue; // The following pull captures the newer revision.
    if (response.status === 400 || response.status === 413) {
      rejected.push(id);
      await db.syncState.update(id, { pending: undefined });
      continue;
    }
    if (!response.ok) throw new Error('Cloud save unavailable.');
    const receipt = await response.json();
    if (receipt?.revision !== expectedRevision + 1) throw new Error('Invalid synchronization receipt.');
    signal.throwIfAborted();
    await db.syncState.put({ id, revision: receipt.revision, digest: pending.digest });
  }
  // Certify clean and update the marker in one transaction. Any subsequent
  // scoring mutation atomically dirties it again, including a note or undo.
  return db.transaction('rw', [...graphTables(db), db.syncState, db.cacheStatus], async () => {
    const currentIds = await db.matches.toCollection().primaryKeys();
    const unresolved: string[] = [];
    let clean = true;
    for (const id of currentIds) {
      const state = await db.syncState.get(id);
      const snapshot = await readGraph(db, id);
      if (state?.conflict) unresolved.push(id);
      if (!state || state.pending || state.conflict || !snapshot || state.digest !== await Dexie.waitFor(snapshotDigest(snapshot))) clean = false;
    }
    if ((await db.cacheStatus.get('status'))?.dirty !== !clean) {
      await db.cacheStatus.put({ id: 'status', dirty: !clean });
    }
    return { unresolved, rejected, clean };
  });
}
