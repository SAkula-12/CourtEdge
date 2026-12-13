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

function isIntegerInRange(value: unknown, minimum: number, maximum: number): value is number {
  return isFiniteNumber(value) && Number.isInteger(value) && value >= minimum && value <= maximum;
}

function isSafeText(value: unknown, maximumLength: number): value is string {
  return typeof value === 'string' && value.length <= maximumLength &&
    !/[\u0000-\u001f\u007f]/u.test(value);
}

function isBoundedIdentifier(value: unknown): value is string {
  return isSafeText(value, 128) && value.length > 0;
}

function hasOnlyKeys(value: Record<string, unknown>, allowedKeys: readonly string[]): boolean {
  const keys = Reflect.ownKeys(value);
  return keys.length <= allowedKeys.length &&
    keys.every((key) => typeof key === 'string' && allowedKeys.includes(key));
}

function hasOwn(value: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function isOptionalIntegerPropertyInRange(
  value: Record<string, unknown>,
  key: string,
  minimum: number,
  maximum: number,
): boolean {
  return !hasOwn(value, key) || value[key] === undefined ||
    isIntegerInRange(value[key], minimum, maximum);
}

function isOptionalServerProperty(value: Record<string, unknown>, key: string): boolean {
  return !hasOwn(value, key) || value[key] === undefined ||
    value[key] === 'PLAYER' || value[key] === 'OPPONENT';
}

const ENVELOPE_KEYS = ['type', 'sessionId', 'state'] as const;
const STATE_KEYS = [
  'matchId',
  'setup',
  'score',
  'targetGames',
  'pointsInGame',
  'setsPlayed',
  'pendingDecision',
  'phase',
  'courtSide',
  'pressureContext',
] as const;
const SCORE_KEYS = [
  'playerPoints',
  'opponentPoints',
  'playerGames',
  'opponentGames',
  'playerSets',
  'opponentSets',
  'currentServer',
  'isTiebreak',
  'isMatchTiebreak',
  'tiebreakTargetPoints',
  'isDeuce',
  'advantage',
  'tiebreakFirstServer',
] as const;
const SETUP_KEYS = [
  'playerName',
  'opponentName',
  'format',
  'surface',
  'firstServer',
  'targetGames',
  'tiebreakTargetPoints',
  'tiebreakProcedure',
  'thirdSetFormat',
  'scoringFormat',
] as const;
const SET_ITEM_KEYS = [
  'id',
  'matchId',
  'setNumber',
  'playerGames',
  'opponentGames',
  'tiebreak',
  'winner',
] as const;

const VALID_DECISIONS = new Set<Exclude<PendingDecisionType, null>>([
  'SET_TIEBREAK',
  'MATCH_TIEBREAK',
]);

const VALID_TIEBREAK_PROCEDURES = new Set(['standard', 'coman', 'manual']);
const VALID_THIRD_SET_FORMATS = new Set(['full-set', '10-point-match-tiebreak']);
const VALID_SCORING_FORMATS = new Set(['ad', 'no-ad']);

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
  try {
    return validateSyncEnvelope(value);
  } catch {
    return false;
  }
}

function validateSyncEnvelope(value: unknown): boolean {
  if (!isRecord(value) || !hasOnlyKeys(value, ENVELOPE_KEYS)) return false;
  if (!hasOwn(value, 'type') || value.type !== 'SYNC_STATE') return false;
  if (!hasOwn(value, 'sessionId') || !hasOwn(value, 'state')) return false;
  if (!isBoundedIdentifier(value.sessionId)) {
    return false;
  }
  if (!isRecord(value.state) || !hasOnlyKeys(value.state, STATE_KEYS)) return false;

  const state = value.state;
  if (
    !hasOwn(state, 'matchId') ||
    !isBoundedIdentifier(state.matchId)
  ) {
    return false;
  }

  if (!hasOwn(state, 'score') || !isRecord(state.score) || !hasOnlyKeys(state.score, SCORE_KEYS)) {
    return false;
  }
  const score = state.score;
  const hasValidScore =
    hasOwn(score, 'playerPoints') &&
    isIntegerInRange(score.playerPoints, 0, 10000) &&
    hasOwn(score, 'opponentPoints') &&
    isIntegerInRange(score.opponentPoints, 0, 10000) &&
    hasOwn(score, 'playerGames') &&
    isIntegerInRange(score.playerGames, 0, 10000) &&
    hasOwn(score, 'opponentGames') &&
    isIntegerInRange(score.opponentGames, 0, 10000) &&
    hasOwn(score, 'playerSets') &&
    isIntegerInRange(score.playerSets, 0, 5) &&
    hasOwn(score, 'opponentSets') &&
    isIntegerInRange(score.opponentSets, 0, 5) &&
    hasOwn(score, 'currentServer') &&
    (score.currentServer === 'PLAYER' || score.currentServer === 'OPPONENT') &&
    hasOwn(score, 'isTiebreak') &&
    typeof score.isTiebreak === 'boolean' &&
    hasOwn(score, 'isMatchTiebreak') &&
    typeof score.isMatchTiebreak === 'boolean' &&
    isOptionalIntegerPropertyInRange(score, 'tiebreakTargetPoints', 1, 10000) &&
    hasOwn(score, 'isDeuce') &&
    typeof score.isDeuce === 'boolean' &&
    (!hasOwn(score, 'advantage') || score.advantage === undefined ||
      score.advantage === 'PLAYER' || score.advantage === 'OPPONENT') &&
    isOptionalServerProperty(score, 'tiebreakFirstServer');

  if (!hasValidScore) return false;

  if (!hasOwn(state, 'setup')) return false;
  if (state.setup !== null) {
    if (!isRecord(state.setup) || !hasOnlyKeys(state.setup, SETUP_KEYS)) return false;
    const setup = state.setup;
    if (
      !hasOwn(setup, 'playerName') ||
      !isSafeText(setup.playerName, 200) ||
      !hasOwn(setup, 'opponentName') ||
      !isSafeText(setup.opponentName, 200) ||
      !hasOwn(setup, 'format') ||
      !isSafeText(setup.format, 200) ||
      !hasOwn(setup, 'surface') ||
      !isSafeText(setup.surface, 100) ||
      !hasOwn(setup, 'firstServer') ||
      (setup.firstServer !== 'PLAYER' && setup.firstServer !== 'OPPONENT') ||
      !hasOwn(setup, 'tiebreakProcedure') ||
      typeof setup.tiebreakProcedure !== 'string' ||
      !VALID_TIEBREAK_PROCEDURES.has(setup.tiebreakProcedure) ||
      !hasOwn(setup, 'thirdSetFormat') ||
      typeof setup.thirdSetFormat !== 'string' ||
      !VALID_THIRD_SET_FORMATS.has(setup.thirdSetFormat) ||
      !hasOwn(setup, 'scoringFormat') ||
      typeof setup.scoringFormat !== 'string' ||
      !VALID_SCORING_FORMATS.has(setup.scoringFormat)
    ) {
      return false;
    }
    if (!isOptionalIntegerPropertyInRange(setup, 'targetGames', 1, 10000)) return false;
    if (!isOptionalIntegerPropertyInRange(setup, 'tiebreakTargetPoints', 1, 10000)) return false;
  }

  if (!hasOwn(state, 'targetGames') || !isIntegerInRange(state.targetGames, 1, 10000)) return false;
  if (
    !hasOwn(state, 'pointsInGame') ||
    !isIntegerInRange(state.pointsInGame, 0, 10000)
  ) {
    return false;
  }

  if (!hasOwn(state, 'setsPlayed') || !Array.isArray(state.setsPlayed) || state.setsPlayed.length > 5) {
    return false;
  }
  const seenSetNumbers = new Set<number>();
  for (const setItem of state.setsPlayed) {
    if (!isRecord(setItem) || !hasOnlyKeys(setItem, SET_ITEM_KEYS)) {
      return false;
    }
    if (
      !hasOwn(setItem, 'id') ||
      !isBoundedIdentifier(setItem.id) ||
      !hasOwn(setItem, 'matchId') ||
      !isBoundedIdentifier(setItem.matchId) ||
      !hasOwn(setItem, 'setNumber') ||
      !isIntegerInRange(setItem.setNumber, 1, 5) ||
      setItem.matchId !== state.matchId ||
      seenSetNumbers.has(setItem.setNumber) ||
      !hasOwn(setItem, 'playerGames') ||
      !isIntegerInRange(setItem.playerGames, 0, 10000) ||
      !hasOwn(setItem, 'opponentGames') ||
      !isIntegerInRange(setItem.opponentGames, 0, 10000) ||
      !hasOwn(setItem, 'tiebreak') ||
      typeof setItem.tiebreak !== 'boolean'
    ) {
      return false;
    }
    seenSetNumbers.add(setItem.setNumber);
    if (
      hasOwn(setItem, 'winner') &&
      setItem.winner !== undefined &&
      setItem.winner !== 'PLAYER' &&
      setItem.winner !== 'OPPONENT'
    ) {
      return false;
    }
  }

  const validDecision = hasOwn(state, 'pendingDecision') && (
    state.pendingDecision === null ||
    (typeof state.pendingDecision === 'string' && VALID_DECISIONS.has(state.pendingDecision as Exclude<PendingDecisionType, null>))
  );

  const validPhase = hasOwn(state, 'phase') &&
    typeof state.phase === 'string' &&
    VALID_PHASES.has(state.phase);
  const validCourtSide: boolean = hasOwn(state, 'courtSide') &&
    ((state.courtSide as CourtSide) === 'DEUCE' || (state.courtSide as CourtSide) === 'AD');
  const validPressure = hasOwn(state, 'pressureContext') && (
    state.pressureContext === null ||
    (typeof state.pressureContext === 'string' && VALID_PRESSURE.has(state.pressureContext as Exclude<PressureContext, null>))
  );

  return validDecision && validPhase && validCourtSide && validPressure;
}
