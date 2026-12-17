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
      method: 'GET',
      cache: 'no-store',
    });
    if (!response.ok) return false;
    const data = (await response.json()) as { authenticated?: unknown };
    return data?.authenticated === true;
  } catch {
    return false;
  }
}
