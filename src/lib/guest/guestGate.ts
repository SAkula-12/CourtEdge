export function shouldGateGuestNewMatch(params: {
  isAuthenticated: boolean;
  completedMatchCount: number;
}): boolean {
  return !params.isAuthenticated && params.completedMatchCount >= 1;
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
