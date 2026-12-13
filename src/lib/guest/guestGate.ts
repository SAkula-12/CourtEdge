export function shouldGateGuestNewMatch(params?: {
  isAuthenticated: boolean;
  completedMatchCount: number;
}): boolean {
  // Guest Mode supports unlimited local matches stored in Dexie.
  void params;
  return false;
}

export async function checkAccountAuthenticated(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    const response = await fetch('/api/account/court', {
      method: 'POST',
      cache: 'no-store',
    });
    return response.ok;
  } catch {
    return false;
  }
}
