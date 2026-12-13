export const GUEST_SESSION_KEY = 'courtedge_guest_session';
const GUEST_EVENT = 'courtedge-guest-change';

export function startGuestSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUEST_SESSION_KEY, '1');
    window.dispatchEvent(new Event(GUEST_EVENT));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function isGuestSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(GUEST_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function endGuestSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(GUEST_SESSION_KEY);
    window.dispatchEvent(new Event(GUEST_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function subscribeGuestSession(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === GUEST_SESSION_KEY) callback();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(GUEST_EVENT, callback);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(GUEST_EVENT, callback);
  };
}
