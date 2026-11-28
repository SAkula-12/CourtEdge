import type {
  CourtSide,
  PendingDecisionType,
  PressureContext,
} from '@/stores/matchStore';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

const VALID_DECISIONS = new Set<Exclude<PendingDecisionType, null>>([
  'SET_TIEBREAK',
  'MATCH_TIEBREAK',
]);

const VALID_PHASES = new Set([
  'IDLE',
  'SETUP',
  'PLAYING',
  'POINT_DETAIL',
  'SHOT_DETAIL',
  'FINISHED',
]);

const VALID_PRESSURE = new Set<Exclude<PressureContext, null>>([
  'BREAK_POINT',
  'SET_POINT',
  'MATCH_POINT',
  'BREAK_POINT_AGAINST',
]);

export function isValidSyncEnvelope(
  value: unknown,
): value is { type: 'SYNC_STATE'; sessionId: string; state: Record<string, unknown> } {
  if (!isRecord(value) || value.type !== 'SYNC_STATE') return false;
  if (typeof value.sessionId !== 'string' || value.sessionId.length === 0 || value.sessionId.length > 128) {
    return false;
  }
  if (!isRecord(value.state)) return false;

  const state = value.state;
  if (typeof state.matchId !== 'string' || state.matchId.length === 0 || state.matchId.length > 128) {
    return false;
  }

  if (!isRecord(state.score)) return false;
  const score = state.score;
  const hasValidScore =
    isFiniteNumber(score.playerPoints) &&
    isFiniteNumber(score.opponentPoints) &&
    isFiniteNumber(score.playerGames) &&
    isFiniteNumber(score.opponentGames) &&
    isFiniteNumber(score.playerSets) &&
    isFiniteNumber(score.opponentSets) &&
    (score.currentServer === 'PLAYER' || score.currentServer === 'OPPONENT') &&
    typeof score.isTiebreak === 'boolean' &&
    typeof score.isMatchTiebreak === 'boolean' &&
    typeof score.isDeuce === 'boolean' &&
    (score.advantage === undefined || score.advantage === null || score.advantage === 'PLAYER' || score.advantage === 'OPPONENT');

  if (!hasValidScore) return false;

  if (state.setup !== null) {
    if (!isRecord(state.setup)) return false;
    if (typeof state.setup.playerName !== 'string' || typeof state.setup.opponentName !== 'string') {
      return false;
    }
  }

  if (!isFiniteNumber(state.targetGames)) return false;
  if (state.pointsInGame !== undefined && !isFiniteNumber(state.pointsInGame)) return false;

  if (state.setsPlayed !== undefined) {
    if (!Array.isArray(state.setsPlayed)) return false;
    for (const setItem of state.setsPlayed) {
      if (!isRecord(setItem) || !isFiniteNumber(setItem.playerGames) || !isFiniteNumber(setItem.opponentGames)) {
        return false;
      }
    }
  }

  const validDecision =
    state.pendingDecision === null ||
    (typeof state.pendingDecision === 'string' && VALID_DECISIONS.has(state.pendingDecision as Exclude<PendingDecisionType, null>));

  const validPhase = typeof state.phase === 'string' && VALID_PHASES.has(state.phase);
  const validCourtSide: boolean = (state.courtSide as CourtSide) === 'DEUCE' || (state.courtSide as CourtSide) === 'AD';
  const validPressure =
    state.pressureContext === null ||
    (typeof state.pressureContext === 'string' && VALID_PRESSURE.has(state.pressureContext as Exclude<PressureContext, null>));

  return validDecision && validPhase && validCourtSide && validPressure;
}
