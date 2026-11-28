export function isValidMatchId(matchId: unknown): matchId is string {
  return typeof matchId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(matchId);
}
