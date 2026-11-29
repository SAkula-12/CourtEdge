import Dexie, { type ObservabilitySet } from 'dexie';
import { openPrivateCourt, type CourtEdgeDB } from '../db';
import { importCacheKey } from './encryption';
import { isUuid } from './graph';
import { resolveConflict, SessionChanged, synchronize } from './synchronize';
import { useMatchStore } from '@/stores/matchStore';

export type CourtState = { ready: boolean; message: string; unresolved: string[]; busy: boolean };
export const initialCourt: CourtState = { ready: false, message: 'Opening your private court…', unresolved: [], busy: false };
export const courtLock = (id: string) => 'courtedge:private-court:' + id;
export const lockChannel = 'courtedge:lock-court';

export function startCourt(publish: (state: CourtState) => void) {
  const controller = new AbortController();
  const { signal } = controller;
  let cache: CourtEdgeDB | undefined;
  let accountId = '';
  let busy = false;
  let state = initialCourt;
  function update(partial: Partial<CourtState>) {
    if (!signal.aborted) publish(state = { ...state, ...partial });
  }
  const activeMatch = () => useMatchStore.getState().matchId;
  function loseAccess() {
    controller.abort();
    cache?.close();
    document.body.hidden = true;
    window.location.replace('/account');
  }
  async function sync(choice?: { id: string; useCloud: boolean }) {
    if (!cache || busy || signal.aborted) return;
    busy = true;
    update({ busy: true, message: 'Checking cloud history…' });
    try {
      if (choice) {
        // Prevent another point against the old score while replacing an active graph.
        const replacesActive = choice.useCloud && activeMatch() === choice.id;
        if (replacesActive) document.body.inert = true;
        try { await resolveConflict(cache, choice.id, choice.useCloud); }
        catch (error) { if (replacesActive) document.body.inert = false; throw error; }
        if (replacesActive) { location.reload(); return; }
      }
      const report = await synchronize(cache, accountId, signal, activeMatch);
      update({ ready: true, unresolved: report.unresolved,
        message: report.rejected.length ? 'These matches exceed cloud limits or contain invalid records and remain on this device: ' +
          report.rejected.map(id => id.slice(0,8)).join(', ') :
          report.clean ? 'Cloud history is up to date.' : 'This device has changes to synchronize.' });
    } catch (error) {
      if (error instanceof SessionChanged) { loseAccess(); return; }
      update({ ready: true, message: navigator.onLine ? 'Cloud sync unavailable. Changes stay on this device.' : 'Offline. Changes stay on this device.' });
    } finally {
      busy = false;
      update({ busy: false });
    }
  }
  function recheck() { if (document.visibilityState === 'visible') void sync(); }
  function onRestore(event: PageTransitionEvent) { if (event.persisted) location.reload(); }
  function onLeave(event: PageTransitionEvent) {
    if (event.persisted) document.body.hidden = true;
    controller.abort();
    cache?.close();
  }
  async function unlock() {
    const response = await fetch('/api/account/court', { method: 'POST', cache: 'no-store', signal });
    if ([401,403].includes(response.status)) {
      update({ message: 'Sign in to an eligible account to open your private court.' });
      return;
    }
    if (!response.ok) throw new Error('Court unavailable');
    const grant = await response.json();
    if (!isUuid(grant?.accountId)) throw new Error('Court unavailable');
    accountId = grant.accountId;
    const key = await importCacheKey(grant.key);
    signal.throwIfAborted();
    await navigator.locks.request(courtLock(accountId), { ifAvailable: true }, async lock => {
      if (!lock) {
        update({ message: 'Close the private court in your other tab, then reopen it here.' });
        return;
      }
      signal.throwIfAborted();
      const channel = new BroadcastChannel(lockChannel);
      channel.onmessage = event => { if (event.data === accountId) loseAccess(); };
      try {
        cache = await openPrivateCourt(accountId, key);
        signal.throwIfAborted();
        await sync();
        signal.throwIfAborted();
        let debounce: ReturnType<typeof setTimeout> | undefined;
        // Listen to committed tennis mutations. The encrypted middleware writes
        // the dirty marker in the same IDB transaction below Dexie's observers.
        const prefixes = ['matches', 'sets', 'games', 'points', 'notes'].map(name => 'idb://' + cache!.name + '/' + name + '/');
        const onMutation = (parts: ObservabilitySet) => {
          if (!Object.keys(parts).some(part => prefixes.some(prefix => part.startsWith(prefix)))) return;
          if (!busy) update({ message: 'This device has changes to synchronize.' });
          clearTimeout(debounce);
          debounce = setTimeout(recheck, 1600);
        };
        Dexie.on('storagemutated', onMutation);
        const timer = setInterval(recheck, 45000);
        window.addEventListener('online', recheck);
        document.addEventListener('visibilitychange', recheck);
        try {
          await new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }));
        } finally {
          clearTimeout(debounce);
          clearInterval(timer);
          Dexie.on.storagemutated.unsubscribe(onMutation);
          window.removeEventListener('online', recheck);
          document.removeEventListener('visibilitychange', recheck);
        }
      } finally {
        cache?.close();
        channel.close();
      }
    });
  }
  window.addEventListener('pagehide', onLeave);
  window.addEventListener('pageshow', onRestore);
  void unlock().catch(() => update({ ready: false, message: 'Your private court could not open. Check your connection and reopen it.' }));
  return {
    sync,
    close() {
      controller.abort();
      cache?.close();
      window.removeEventListener('pagehide', onLeave);
      window.removeEventListener('pageshow', onRestore);
    },
  };
}
