import { create } from 'zustand';
import { db } from '@/lib/db';
import type { DBMatch, DBSet, DBGame, DBPoint, DBNote } from '@/lib/db';
import { PointClassification } from '@/models/types';
import type { CriticalPointFlagType, TiebreakProcedure, ThirdSetFormat, ScoringFormat } from '@/models/types';

/* ------------------------------------------------------------------ */
/*  Tennis scoring helpers                                            */
/* ------------------------------------------------------------------ */

const POINT_LABELS = ['0', '15', '30', '40'] as const;

function nextPointScore(current: number): number {
  // 0→1→2→3  (maps to 0,15,30,40 via POINT_LABELS)
  return current + 1;
}

/* ------------------------------------------------------------------ */
/*  Store shape                                                       */
/* ------------------------------------------------------------------ */

export interface MatchSetup {
  playerName: string;
  opponentName: string;
  format: 'BEST_OF_1' | 'BEST_OF_3' | 'BEST_OF_5' | string;
  surface: string;
  firstServer: 'PLAYER' | 'OPPONENT';
  targetGames?: number;
  tiebreakTargetPoints?: number;
  // Tournament-grade settings
  tiebreakProcedure: TiebreakProcedure;
  thirdSetFormat: ThirdSetFormat;
  scoringFormat: ScoringFormat;
}

/** Which side of the court the server is on */
export type CourtSide = 'DEUCE' | 'AD';

export interface LiveScore {
  playerPoints: number;  // 0-3 index into POINT_LABELS, or raw count in tiebreak
  opponentPoints: number;
  playerGames: number;
  opponentGames: number;
  playerSets: number;
  opponentSets: number;
  currentServer: 'PLAYER' | 'OPPONENT';
  isTiebreak: boolean;
  isMatchTiebreak: boolean;   // 10-point match tiebreak (3rd set format)
  tiebreakTargetPoints?: number; // Target score for tiebreak (e.g., 7, 10, or custom)
  isDeuce: boolean;
  advantage?: 'PLAYER' | 'OPPONENT';
  /** Who served the very first point of this tiebreak (for next-set transition) */
  tiebreakFirstServer?: 'PLAYER' | 'OPPONENT';
}

/** System-detected pressure context (Section 18.2) */
export type PressureContext =
  | 'BREAK_POINT'
  | 'SET_POINT'
  | 'MATCH_POINT'
  | 'BREAK_POINT_AGAINST'
  | null;

export type PendingDecisionType = 'SET_TIEBREAK' | 'MATCH_TIEBREAK' | null;

/** Snapshot stored per-point for undo */
export interface UndoSnapshot {
  score: LiveScore;
  pointsInGame: number;
  currentSetId: string;
  currentGameId: string;
  setsPlayed: DBSet[];
  phase: MatchState['phase'];
  pendingDecision: PendingDecisionType;
  /** Whether a change-ends banner was showing */
  showChangeEnds: boolean;
  changeEndsReason?: string;
  /** DB entities to delete on undo */
  pointId: string;
  /** If the point ended a game, we created a new game — need to delete it too */
  createdGameId?: string;
  /** If the point ended a set, we created a new set — need to delete it too */
  createdSetId?: string;
  /** If the previous game had no winner yet but we set one, revert it */
  previousGameId?: string;
  /** If the previous set was updated, revert it */
  previousSetId?: string;
  previousSetData?: Partial<DBSet>;
  previousGameWinner?: 'PLAYER' | 'OPPONENT' | undefined;
  /** If match status was changed */
  previousMatchStatus?: 'IN_PROGRESS' | 'COMPLETED' | 'SUSPENDED';
  previousMatchResult?: Partial<DBMatch>;
}

export type UserRole = 'PRIMARY' | 'CO_SCORER' | 'OBSERVER' | 'SPECTATOR';

export interface ApprovalRequest {
  id: string;
  type: 'END_MATCH' | 'SUSPEND_MATCH';
  status: 'PENDING' | 'APPROVED' | 'DENIED';
  reason?: string;
  requestedBy?: string;
  requestedAt: string;
}

interface MatchState {
  // Role
  role: UserRole;

  // State
  phase: 'IDLE' | 'SETUP' | 'PLAYING' | 'POINT_DETAIL' | 'SHOT_DETAIL' | 'FINISHED';
  matchId: string | null;
  setup: MatchSetup | null;
  targetGames: number;
  pendingDecision: PendingDecisionType;
  score: LiveScore;
  pendingPointWinner: 'PLAYER' | 'OPPONENT' | null;
  pendingClassification: PointClassification | null;
  currentSetId: string | null;
  currentGameId: string | null;
  pointsInGame: number;
  setsPlayed: DBSet[];

  // Approval requests (Co-Scorer Guardrail)
  pendingApprovalRequest: ApprovalRequest | null;
  waitingForApproval: ApprovalRequest | null;
  setPendingApprovalRequest: (req: ApprovalRequest | null) => void;
  setWaitingForApproval: (req: ApprovalRequest | null) => void;

  // Point-level metadata (Section 16 & 18)
  pendingPointNote: string;
  pendingPointFlags: CriticalPointFlagType[];

  // System detection (Section 18.2)
  pressureContext: PressureContext;
  pressurePromptDismissed: boolean;

  // Tiebreak UI state
  courtSide: CourtSide;
  showChangeEnds: boolean;
  changeEndsReason?: string;

  // Undo stack (Section 17)
  undoStack: UndoSnapshot[];
  canUndo: boolean;

  // Offline sync (Section 19)
  isOnline: boolean;
  unsyncedCount: number;
  writeError: string | null;
  clearWriteError: () => void;

  // Actions
  startSetup: () => void;
  confirmSetup: (setup: MatchSetup) => Promise<void>;
  selectPointWinner: (winner: 'PLAYER' | 'OPPONENT') => void;
  selectClassification: (classification: PointClassification) => Promise<void>;
  confirmShotType: (shotType: string) => Promise<void>;
  confirmPoint: (classification: PointClassification, shotType?: string) => Promise<void>;
  resolveSetTiebreakDecision: (playTiebreak: boolean, targetPoints?: number) => Promise<void>;
  resolveMatchTiebreakDecision: (playMatchTiebreak: boolean, targetPoints?: number) => Promise<void>;
  cancelPointDetail: () => void;
  getPointLabel: (side: 'PLAYER' | 'OPPONENT') => string;
  setRole: (role: UserRole) => void;

  // New actions
  setPointNote: (note: string) => void;
  togglePointFlag: (flag: CriticalPointFlagType) => void;
  dismissPressurePrompt: () => void;
  dismissChangeEnds: () => void;
  manualChangeEnds: () => void;
  switchServer: () => void;
  undoLastPoint: () => Promise<void>;
  finishMatch: (reason?: 'COMPLETED' | 'PLAYER_FORFEIT' | 'OPPONENT_FORFEIT' | 'CANCEL') => Promise<void>;
  resetMatch: () => void;
  suspendMatch: () => Promise<void>;
  saveGameNote: (text: string) => Promise<void>;
  saveMatchNote: (text: string) => Promise<void>;
  refreshSyncStatus: () => Promise<void>;
  setOnlineStatus: (online: boolean) => void;

  // Session recovery & DB hydration
  isRecovering: boolean;
  recoverActiveMatch: (matchIdToRecover?: string) => Promise<boolean>;
}

/* ------------------------------------------------------------------ */
/*  ID helper                                                         */
/* ------------------------------------------------------------------ */

function uid(): string {
  return crypto.randomUUID();
}

const MAX_SHORT_TEXT = 64;
const MAX_NOTE_TEXT = 4000;
const MIN_COUNT = 1;
const MAX_COUNT = 10000;

/**
 * Strip disallowed control characters (matching cloud snapshot `shortText` rules),
 * trim whitespace, cap to `max` UTF-16 code units without splitting surrogate pairs,
 * and re-trim any trailing whitespace exposed by truncation.
 */
function sanitizeText(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  const cleaned = Array.from(value)
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127);
    })
    .join('')
    .trim();
  if (!cleaned) return '';
  let sliced = cleaned.slice(0, max);
  if (sliced.length === max) {
    const lastCode = sliced.charCodeAt(sliced.length - 1);
    if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
      sliced = sliced.slice(0, -1);
    }
  }
  return sliced.trim();
}

/**
 * Clamp a numeric count to a safe integer in `[min, max]`, falling back to
 * `fallback` when missing or non-finite.
 */
function clampCount(value: unknown, fallback: number, min = MIN_COUNT, max = MAX_COUNT): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

/**
 * Determine how many sets a player needs to win.
 * - BEST_OF_1 → 1, BEST_OF_3 → 2, BEST_OF_5 → 3
 * - Custom strings: extract the first number and treat it as total sets.
 *   e.g. "4 set game" → need ceil(4/2) = 2 sets to win.
 *   Falls back to 2 (best-of-3 behaviour) if no number is found.
 */
function getSetsToWin(format: string): number {
  if (format === 'BEST_OF_1') return 1;
  if (format === 'BEST_OF_3') return 2;
  if (format === 'BEST_OF_5') return 3;

  // A game-count format describes one set, unless a set count is explicit.
  const match = format.match(/best[ _-]+of[ _-]+(\d+)|(\d+)\s+sets?\b/i);
  if (!match && /\d+\s*(?:[-_ ]\s*)?(?:games?\b|game_|pro\b)/i.test(format)) return 1;
  if (match) {
    const totalSets = parseInt(match[1] ?? match[2], 10);
    if (totalSets > 0) return Math.ceil(totalSets / 2);
  }
  return 2; // default: best-of-3
}

/**
 * Smart Format Parsing for "Other" Custom Formats
 * - Presets: BEST_OF_1, BEST_OF_3, BEST_OF_5 → target 6 games.
 * - Preset 8-Game Pro Set → target 8 games.
 * - Custom strings (e.g. "12 game pro set", "4 game short set"):
 *   Parses the integer from string and sets targetGames dynamically.
 */
export function parseTargetGames(format: string): number {
  if (!format) return 6;
  const trimmed = format.trim();
  const lower = trimmed.toLowerCase();

  // Standard preset formats
  if (lower === 'best_of_1' || lower === 'best_of_3' || lower === 'best_of_5') {
    return 6;
  }

  // Preset 8-Game Pro Set
  if (
    lower.includes('8-game') ||
    lower.includes('8 game') ||
    lower.includes('8pro') ||
    lower.includes('8 pro') ||
    lower === '8_game_pro_set'
  ) {
    return 8;
  }

  // Smart Parsing for "Other" custom formats (e.g., "12 game pro set", "12-game pro set", "4 game short set")
  const gameMatch = lower.match(/(\d+)\s*(?:-|game|games|pro|short|set)/i);
  if (gameMatch) {
    const parsed = parseInt(gameMatch[1], 10);
    if (parsed > 0) return parsed;
  }

  // Fallback for any single number in custom format if not "best of X"
  if (!lower.includes('best of') && !lower.includes('best_of')) {
    const numberMatch = lower.match(/(\d+)/);
    if (numberMatch) {
      const parsed = parseInt(numberMatch[1], 10);
      if (parsed > 0) return parsed;
    }
  }

  return 6; // Default standard set
}

/* ------------------------------------------------------------------ */
/*  Tiebreak change-of-ends detection                                 */
/* ------------------------------------------------------------------ */

function shouldChangeEnds(
  totalPointsAfter: number,
  procedure: TiebreakProcedure,
): boolean {
  if (procedure === 'standard') {
    return totalPointsAfter > 0 && totalPointsAfter % 6 === 0;
  }
  // Coman: after 1st point, then every 4 points (1, 5, 9, 13, ...)
  if (totalPointsAfter === 1) return true;
  if (totalPointsAfter > 1 && (totalPointsAfter - 1) % 4 === 0) return true;
  return false;
}

/* ------------------------------------------------------------------ */
/*  Tiebreak service rotation                                         */
/* ------------------------------------------------------------------ */

function tiebreakServerForPoint(
  totalPoints: number,
  firstServer: 'PLAYER' | 'OPPONENT',
): 'PLAYER' | 'OPPONENT' {
  const other = firstServer === 'PLAYER' ? 'OPPONENT' : 'PLAYER';
  if (totalPoints === 0) return firstServer;
  const groupIndex = Math.floor((totalPoints - 1) / 2);
  return groupIndex % 2 === 0 ? other : firstServer;
}

function tiebreakCourtSide(totalPoints: number): CourtSide {
  return totalPoints % 2 === 0 ? 'DEUCE' : 'AD';
}

function standardCourtSide(totalPoints: number): CourtSide {
  return totalPoints % 2 === 0 ? 'DEUCE' : 'AD';
}

/* ------------------------------------------------------------------ */
/*  Pressure context detection (Section 18.2)                         */
/* ------------------------------------------------------------------ */

function detectPressureContext(
  score: LiveScore,
  setup: MatchSetup,
): PressureContext {
  const setsToWin = getSetsToWin(setup.format);
  const targetGames = setup.targetGames ?? parseTargetGames(setup.format);

  const isReceiverPlayer = score.currentServer === 'OPPONENT';
  const isReceiverOpponent = score.currentServer === 'PLAYER';

  // In a standard game (non-tiebreak), check for break/set/match points.
  if (!score.isTiebreak && !score.isMatchTiebreak) {
    const pp = score.playerPoints;
    const op = score.opponentPoints;

    const decidingPoint = setup.scoringFormat === 'no-ad' && pp === 3 && op === 3;
    const playerCanWinGame = decidingPoint || (pp >= 3 && pp > op);
    const opponentCanWinGame = decidingPoint || (op >= 3 && op > pp);
    const playerOnSetPoint = playerCanWinGame && score.playerGames + 1 >= targetGames &&
      score.playerGames + 1 - score.opponentGames >= 2;
    const opponentOnSetPoint = opponentCanWinGame && score.opponentGames + 1 >= targetGames &&
      score.opponentGames + 1 - score.playerGames >= 2;

    const playerOnMatchPoint = playerOnSetPoint && (score.playerSets + 1 >= setsToWin);
    const opponentOnMatchPoint = opponentOnSetPoint && (score.opponentSets + 1 >= setsToWin);

    if (playerOnMatchPoint || opponentOnMatchPoint) return 'MATCH_POINT';
    if (playerOnSetPoint || opponentOnSetPoint) return 'SET_POINT';

    if (isReceiverPlayer && playerCanWinGame) return 'BREAK_POINT';
    if (isReceiverOpponent && opponentCanWinGame) return 'BREAK_POINT_AGAINST';
  } else {
    const pp = score.playerPoints;
    const op = score.opponentPoints;

    const tbTarget = score.tiebreakTargetPoints || (score.isMatchTiebreak ? 10 : 7);
    const playerOnTBPoint = pp >= (tbTarget - 1) && pp > op;
    const opponentOnTBPoint = op >= (tbTarget - 1) && op > pp;

    if (score.isMatchTiebreak) {
      if (playerOnTBPoint || opponentOnTBPoint) return 'MATCH_POINT';
    } else {
      const playerOnMatchPoint = playerOnTBPoint && (score.playerSets + 1 >= setsToWin);
      const opponentOnMatchPoint = opponentOnTBPoint && (score.opponentSets + 1 >= setsToWin);
      if (playerOnMatchPoint || opponentOnMatchPoint) return 'MATCH_POINT';
      if (playerOnTBPoint || opponentOnTBPoint) return 'SET_POINT';
    }
  }

  return null;
}

/* ------------------------------------------------------------------ */
/*  Zustand store                                                     */
/* ------------------------------------------------------------------ */

let pendingScoringWrite: Promise<void> | undefined;

async function runScoringWrite(write: () => Promise<void>, waitForActiveWrite = false): Promise<void> {
  if (useMatchStore.getState().isRecovering) return;
  while (pendingScoringWrite) {
    if (!waitForActiveWrite) return;
    await pendingScoringWrite.catch(() => undefined);
  }
  const operation = Promise.resolve().then(async () => {
    useMatchStore.setState({ writeError: null });
    await write();
  });
  pendingScoringWrite = operation;
  try {
    await operation;
  } catch (error) {
    useMatchStore.setState({ writeError: 'CourtEdge could not save the change. Try again.' });
    throw error;
  } finally {
    pendingScoringWrite = undefined;
  }
}

const initialScore: LiveScore = {
  playerPoints: 0,
  opponentPoints: 0,
  playerGames: 0,
  opponentGames: 0,
  playerSets: 0,
  opponentSets: 0,
  currentServer: 'PLAYER',
  isTiebreak: false,
  isMatchTiebreak: false,
  isDeuce: false,
};

export const useMatchStore = create<MatchState>((set, get) => ({
  role: 'PRIMARY',
  setRole: (role) => set({ role }),
  pendingApprovalRequest: null,
  waitingForApproval: null,
  setPendingApprovalRequest: (pendingApprovalRequest) => set({ pendingApprovalRequest }),
  setWaitingForApproval: (waitingForApproval) => set({ waitingForApproval }),
  phase: 'IDLE',
  matchId: null,
  setup: null,
  targetGames: 6,
  pendingDecision: null,
  score: { ...initialScore },
  pendingPointWinner: null,
  pendingClassification: null,
  currentSetId: null,
  currentGameId: null,
  pointsInGame: 0,
  setsPlayed: [],

  // Point metadata
  pendingPointNote: '',
  pendingPointFlags: [],

  // Pressure
  pressureContext: null,
  pressurePromptDismissed: false,

  // Tiebreak UI
  courtSide: 'DEUCE',
  showChangeEnds: false,
  changeEndsReason: undefined,

  // Undo
  undoStack: [],
  canUndo: false,

  // Sync
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  unsyncedCount: 0,
  writeError: null,
  clearWriteError: () => set({ writeError: null }),
  isRecovering: false,

  /* ---- Lifecycle ---- */

  startSetup: () => set({ phase: 'SETUP' }),

  confirmSetup: async (setup) => {
    if (get().role !== 'PRIMARY') return;
    return runScoringWrite(async () => {
      const state = get();
      if (state.role !== 'PRIMARY') return;
      const { phase, matchId: activeMatchId } = state;
      if ((phase !== 'SETUP' && phase !== 'IDLE') || activeMatchId) return;
    const matchId = uid();
    const setId = uid();
    const gameId = uid();

    const playerName = sanitizeText(setup.playerName, MAX_SHORT_TEXT) || 'Player';
    const opponentName = sanitizeText(setup.opponentName, MAX_SHORT_TEXT) || 'Opponent';
    const format = sanitizeText(setup.format, MAX_SHORT_TEXT);
    const surface = sanitizeText(setup.surface, MAX_SHORT_TEXT);
    const defaultTargetGames = clampCount(parseTargetGames(format), 6);
    const targetGames = setup.targetGames !== undefined
      ? clampCount(setup.targetGames, defaultTargetGames)
      : defaultTargetGames;
    const tiebreakTargetPoints = setup.tiebreakTargetPoints !== undefined
      ? clampCount(setup.tiebreakTargetPoints, 7)
      : undefined;
    const fullSetup: MatchSetup = {
      ...setup,
      playerName,
      opponentName,
      format,
      surface,
      targetGames,
      ...(tiebreakTargetPoints !== undefined ? { tiebreakTargetPoints } : {}),
    };

    const dbMatch: DBMatch = {
      id: matchId,
      playerName,
      opponentName,
      date: new Date().toISOString(),
      surface,
      format: format as DBMatch['format'],
      status: 'IN_PROGRESS',
      firstServer: setup.firstServer,
      synced: 0,
      tiebreakProcedure: setup.tiebreakProcedure,
      thirdSetFormat: setup.thirdSetFormat,
      scoringFormat: setup.scoringFormat,
      targetGames,
    };

    const dbSet: DBSet = {
      id: setId,
      matchId,
      setNumber: 1,
      playerGames: 0,
      opponentGames: 0,
      tiebreak: false,
    };

    const dbGame: DBGame = {
      id: gameId,
      setId,
      matchId,
      gameNumber: 1,
      server: setup.firstServer,
      isTiebreak: false,
    };

    await db.transaction('rw', [db.matches, db.sets, db.games], async () => {
      await db.matches.add(dbMatch);
      await db.sets.add(dbSet);
      await db.games.add(dbGame);
    });

    const unsyncedCount = await db.matches.where('synced').equals(0).count();

    set({
      phase: 'PLAYING',
      matchId,
      setup: fullSetup,
      targetGames,
      pendingDecision: null,
      currentSetId: setId,
      currentGameId: gameId,
      pointsInGame: 0,
      setsPlayed: [dbSet],
      undoStack: [],
      canUndo: false,
      pendingPointNote: '',
      pendingPointFlags: [],
      pressureContext: null,
      pressurePromptDismissed: false,
      courtSide: 'DEUCE',
      showChangeEnds: false,
      changeEndsReason: undefined,
      unsyncedCount,
      score: {
        ...initialScore,
        currentServer: setup.firstServer,
        isMatchTiebreak: false,
      },
    });
    });
  },

  /* ---- Point flow ---- */

  selectPointWinner: (winner) => {
    const state = get();
    if (state.role !== 'PRIMARY') return;
    if (!pendingScoringWrite && !state.isRecovering && !state.pendingDecision) {
      set({ pendingPointWinner: winner, pendingClassification: null, phase: 'POINT_DETAIL' });
    }
  },

  selectClassification: async (classification) => {
    if (classification === PointClassification.WINNER || classification === PointClassification.OPPONENT_WINNER) {
      set({ pendingClassification: classification, phase: 'SHOT_DETAIL' });
    } else {
      await get().confirmPoint(classification);
    }
  },

  confirmShotType: async (shotType) => {
    const state = get();
    if (state.pendingClassification) await state.confirmPoint(state.pendingClassification, shotType);
  },

  cancelPointDetail: () =>
    set({ pendingPointWinner: null, pendingClassification: null, phase: 'PLAYING' }),

  confirmPoint: (classification, shotType) => runScoringWrite(async () => {
    const state = get();
    
    if (state.role !== 'PRIMARY') return;

    const winner = state.pendingPointWinner;
    if (!winner || !state.setup || !state.matchId || !state.currentSetId || !state.currentGameId || state.pendingDecision) return;
    const { score, matchId, currentSetId, currentGameId, pointsInGame, setup } = state;

    const scoringFormat: ScoringFormat = setup?.scoringFormat ?? 'ad';
    const tiebreakProcedure: TiebreakProcedure = setup?.tiebreakProcedure ?? 'standard';

    const undoSnapshot: UndoSnapshot = {
      score: { ...score },
      pointsInGame,
      currentSetId: currentSetId!,
      currentGameId: currentGameId!,
      setsPlayed: [...state.setsPlayed],
      phase: 'PLAYING',
      pendingDecision: state.pendingDecision,
      showChangeEnds: state.showChangeEnds,
      changeEndsReason: state.changeEndsReason,
      pointId: '',
    };

    const pointFlags = state.pendingPointFlags.length > 0
      ? JSON.stringify(state.pendingPointFlags)
      : undefined;
    const note = sanitizeText(state.pendingPointNote, MAX_NOTE_TEXT) || undefined;
    const sanitizedShotType = shotType !== undefined
      ? sanitizeText(shotType, MAX_SHORT_TEXT) || undefined
      : undefined;

    const dbPoint: DBPoint = {
      id: uid(),
      gameId: currentGameId!,
      matchId: matchId!,
      pointNumber: pointsInGame + 1,
      server: score.currentServer,
      winner,
      classification,
      shotType: sanitizedShotType,
      note,
      flags: pointFlags,
      isCritical: state.pendingPointFlags.length > 0 ? 1 : 0,
      timestamp: new Date().toISOString(),
    };
    undoSnapshot.pointId = dbPoint.id;

    const updateScore = async (): Promise<Partial<MatchState>> => {
      const newScore = { ...score };
      let gameWon = false;
      let gameWinner: 'PLAYER' | 'OPPONENT' | null = null;
      let triggerChangeEnds = false;
      let changeEndsMsg: string | undefined = undefined;

      if (score.isTiebreak || score.isMatchTiebreak) {
        if (winner === 'PLAYER') newScore.playerPoints++;
        else newScore.opponentPoints++;

        const p = newScore.playerPoints;
        const o = newScore.opponentPoints;
        const tbTarget = score.tiebreakTargetPoints || (score.isMatchTiebreak ? 10 : 7);

        if ((p >= tbTarget || o >= tbTarget) && Math.abs(p - o) >= 2) {
          gameWon = true;
          gameWinner = p > o ? 'PLAYER' : 'OPPONENT';
        }

        const totalTBPointsAfter = newScore.playerPoints + newScore.opponentPoints;
        const firstServer = score.tiebreakFirstServer ?? score.currentServer;
        newScore.currentServer = tiebreakServerForPoint(totalTBPointsAfter, firstServer);
        newScore.tiebreakFirstServer = firstServer;

        if (tiebreakProcedure !== 'manual') {
          triggerChangeEnds = shouldChangeEnds(totalTBPointsAfter, tiebreakProcedure);
          if (triggerChangeEnds) {
            changeEndsMsg = tiebreakProcedure === 'coman'
              ? `Coman changeover (point ${totalTBPointsAfter}) — switch sides`
              : `Tiebreak changeover (${totalTBPointsAfter} points) — switch sides`;
          }
        }
      } else {
        if (winner === 'PLAYER') newScore.playerPoints = nextPointScore(score.playerPoints);
        else newScore.opponentPoints = nextPointScore(score.opponentPoints);

        const p = newScore.playerPoints;
        const o = newScore.opponentPoints;

        if (p >= 3 && o >= 3) {
          if (scoringFormat === 'no-ad') {
            if (p === o) {
              newScore.isDeuce = true;
              newScore.advantage = undefined;
            } else {
              gameWon = true;
              gameWinner = p > o ? 'PLAYER' : 'OPPONENT';
            }
          } else {
            if (p === o) {
              newScore.isDeuce = true;
              newScore.advantage = undefined;
            } else if (Math.abs(p - o) === 1) {
              newScore.isDeuce = false;
              newScore.advantage = p > o ? 'PLAYER' : 'OPPONENT';
            } else {
              gameWon = true;
              gameWinner = p > o ? 'PLAYER' : 'OPPONENT';
            }
          }
        } else if (p >= 4 || o >= 4) {
          gameWon = true;
          gameWinner = p > o ? 'PLAYER' : 'OPPONENT';
        }
      }

      if (!gameWon) {
        const totalPointsInGame = pointsInGame + 1;
        const nextCourtSide = (score.isTiebreak || score.isMatchTiebreak)
          ? tiebreakCourtSide(newScore.playerPoints + newScore.opponentPoints)
          : standardCourtSide(totalPointsInGame);

        const pressure = detectPressureContext(newScore, state.setup!);
        const newUndoStack = [...state.undoStack, undoSnapshot];

        return {
          score: newScore,
          pendingPointWinner: null,
          pendingPointNote: '',
          pendingPointFlags: [],
          pointsInGame: pointsInGame + 1,
          phase: 'PLAYING',
          pressureContext: pressure,
          pressurePromptDismissed: false,
          courtSide: nextCourtSide,
          showChangeEnds: triggerChangeEnds,
          changeEndsReason: changeEndsMsg,
          undoStack: newUndoStack,
          canUndo: true,
        };
      }

      // Game won — update DB game record
      undoSnapshot.previousGameId = currentGameId!;
      undoSnapshot.previousGameWinner = undefined;
      await db.games.update(currentGameId!, { winner: gameWinner as 'PLAYER' | 'OPPONENT' });

      if (gameWinner === 'PLAYER') newScore.playerGames++;
      else newScore.opponentGames++;

      const pg = newScore.playerGames;
      const og = newScore.opponentGames;
      const targetGames = state.targetGames || parseTargetGames(state.setup?.format || '');

      let setWon = false;
      let setWinner: 'PLAYER' | 'OPPONENT' | null = null;

      if (score.isTiebreak || score.isMatchTiebreak) {
        setWon = true;
        setWinner = gameWinner;
      } else if ((pg >= targetGames || og >= targetGames) && Math.abs(pg - og) >= 2) {
        setWon = true;
        setWinner = pg > og ? 'PLAYER' : 'OPPONENT';
      }

      newScore.playerPoints = 0;
      newScore.opponentPoints = 0;
      newScore.isDeuce = false;
      newScore.advantage = undefined;

      if (!score.isTiebreak && !score.isMatchTiebreak) {
        newScore.currentServer = score.currentServer === 'PLAYER' ? 'OPPONENT' : 'PLAYER';
      } else {
        const tbFirst = score.tiebreakFirstServer ?? score.currentServer;
        newScore.currentServer = tbFirst === 'PLAYER' ? 'OPPONENT' : 'PLAYER';
        newScore.tiebreakFirstServer = undefined;
      }

      undoSnapshot.previousSetId = currentSetId;
      undoSnapshot.previousSetData = {
        playerGames: score.playerGames,
        opponentGames: score.opponentGames,
        winner: undefined,
        tiebreak: Boolean(score.isTiebreak || score.isMatchTiebreak),
      };
      await db.sets.update(currentSetId, { playerGames: pg, opponentGames: og });

      if (!setWon) {
        const isTiedAtTrigger = pg === og && pg === targetGames && !score.isTiebreak;

        if (isTiedAtTrigger) {
          const pressure = detectPressureContext(newScore, state.setup!);
          const newUndoStack = [...state.undoStack, undoSnapshot];

          return {
            score: newScore,
            pendingPointWinner: null,
            pendingPointNote: '',
            pendingPointFlags: [],
            pointsInGame: 0,
            phase: 'PLAYING',
            pendingDecision: 'SET_TIEBREAK',
            pressureContext: pressure,
            pressurePromptDismissed: false,
            courtSide: 'DEUCE',
            showChangeEnds: false,
            undoStack: newUndoStack,
            canUndo: true,
          };
        }

        // Standard continuation game
        const newGameId = uid();
        const nextGameNum = pg + og + 1;
        const newGame: DBGame = {
          id: newGameId,
          setId: currentSetId!,
          matchId: matchId!,
          gameNumber: nextGameNum,
          server: newScore.currentServer,
          isTiebreak: newScore.isTiebreak,
        };
        await db.games.add(newGame);

        undoSnapshot.createdGameId = newGameId;

        const pressure = detectPressureContext(newScore, state.setup!);
        const newUndoStack = [...state.undoStack, undoSnapshot];
        const totalCompletedGames = pg + og;
        const isOddGameChange = tiebreakProcedure !== 'manual' && totalCompletedGames % 2 !== 0;

        return {
          score: newScore,
          pendingPointWinner: null,
          pendingPointNote: '',
          pendingPointFlags: [],
          currentGameId: newGameId,
          pointsInGame: 0,
          phase: 'PLAYING',
          pendingDecision: null,
          pressureContext: pressure,
          pressurePromptDismissed: false,
          courtSide: 'DEUCE',
          showChangeEnds: isOddGameChange,
          changeEndsReason: isOddGameChange
            ? `End of game ${totalCompletedGames} (odd game) — switch sides`
            : undefined,
          undoStack: newUndoStack,
          canUndo: true,
        };
      }

      // Set won
      await db.sets.update(currentSetId!, {
        playerGames: newScore.playerGames,
        opponentGames: newScore.opponentGames,
        winner: setWinner as 'PLAYER' | 'OPPONENT',
        tiebreak: score.isTiebreak || score.isMatchTiebreak,
      });

      if (setWinner === 'PLAYER') newScore.playerSets++;
      else newScore.opponentSets++;

      newScore.isTiebreak = false;
      newScore.isMatchTiebreak = false;
      newScore.tiebreakTargetPoints = undefined;

      const setsToWin = getSetsToWin(state.setup!.format);
      if (newScore.playerSets >= setsToWin || newScore.opponentSets >= setsToWin) {
        undoSnapshot.previousMatchStatus = 'IN_PROGRESS';
        await db.matches.update(matchId!, {
          status: 'COMPLETED',
          winner: newScore.playerSets > newScore.opponentSets ? 'PLAYER' : 'OPPONENT',
          completionReason: 'COMPLETED',
        });

        const newUndoStack = [...state.undoStack, undoSnapshot];
        return {
          score: newScore,
          pendingPointWinner: null,
          pendingPointNote: '',
          pendingPointFlags: [],
          phase: 'FINISHED',
          pendingDecision: null,
          pressureContext: null,
          showChangeEnds: false,
          undoStack: newUndoStack,
          canUndo: true,
        };
      }

      // Check if this is the deciding set (e.g. 1-1 in Best of 3, 2-2 in Best of 5)
      const totalSetsPlayed = newScore.playerSets + newScore.opponentSets;
      const isDecidingSet =
        state.setup?.thirdSetFormat === '10-point-match-tiebreak' &&
        newScore.playerSets === newScore.opponentSets &&
        newScore.playerSets + 1 === setsToWin;

      newScore.playerGames = 0;
      newScore.opponentGames = 0;

      if (isDecidingSet) {
        const pressure = detectPressureContext(newScore, state.setup!);
        const newUndoStack = [...state.undoStack, undoSnapshot];

        return {
          score: newScore,
          pendingPointWinner: null,
          pendingPointNote: '',
          pendingPointFlags: [],
          pointsInGame: 0,
          phase: 'PLAYING',
          pendingDecision: 'MATCH_TIEBREAK',
          pressureContext: pressure,
          pressurePromptDismissed: false,
          courtSide: 'DEUCE',
          showChangeEnds: false,
          undoStack: newUndoStack,
          canUndo: true,
        };
      }

      // Start normal new set
      const previousSetCompletedGames = score.playerGames + score.opponentGames + 1;
      const isOddSetChange = previousSetCompletedGames % 2 !== 0;

      const newSetId = uid();
      const setNum = totalSetsPlayed + 1;
      const newSet: DBSet = {
        id: newSetId,
        matchId: matchId!,
        setNumber: setNum,
        playerGames: 0,
        opponentGames: 0,
        tiebreak: false,
      };
      await db.sets.add(newSet);

      const newGameId = uid();
      const newGame: DBGame = {
        id: newGameId,
        setId: newSetId,
        matchId: matchId!,
        gameNumber: 1,
        server: newScore.currentServer,
        isTiebreak: false,
      };
      await db.games.add(newGame);

      undoSnapshot.createdSetId = newSetId;
      undoSnapshot.createdGameId = newGameId;

      const pressure = detectPressureContext(newScore, state.setup!);
      const newUndoStack = [...state.undoStack, undoSnapshot];

      return {
        score: newScore,
        pendingPointWinner: null,
        pendingPointNote: '',
        pendingPointFlags: [],
        currentSetId: newSetId,
        currentGameId: newGameId,
        pointsInGame: 0,
        setsPlayed: [...state.setsPlayed, newSet],
        phase: 'PLAYING',
        pendingDecision: null,
        pressureContext: pressure,
        pressurePromptDismissed: false,
        courtSide: 'DEUCE',
        showChangeEnds: tiebreakProcedure !== 'manual' && isOddSetChange,
        changeEndsReason: (tiebreakProcedure !== 'manual' && isOddSetChange)
          ? `End of set (${previousSetCompletedGames} games, odd) — switch sides`
          : undefined,
        undoStack: newUndoStack,
        canUndo: true,
      };
    };

    const updates = await db.transaction('rw', [db.points, db.games, db.sets, db.matches], async () => {
      const next = await updateScore();
      await db.points.add({ ...dbPoint, undo: undoSnapshot });
      return next;
    });
    set(updates);
  }),

  /* ---- Interactive Tiebreak Decision Resolvers ---- */

  resolveSetTiebreakDecision: async (playTiebreak, targetPoints) => {
    if (get().role !== 'PRIMARY') return;
    return runScoringWrite(async () => {
      const state = get();
      if (state.role !== 'PRIMARY') return;
      if (state.pendingDecision !== 'SET_TIEBREAK') return;

      const resolvedTargetPoints = clampCount(
        targetPoints !== undefined ? targetPoints : state.setup?.tiebreakTargetPoints,
        7,
      );
      const newScore = { ...state.score };
      const { currentSetId, matchId, score } = state;
      const nextGameNum = score.playerGames + score.opponentGames + 1;
      const newGameId = uid();

      const newGame: DBGame = {
        id: newGameId,
        setId: currentSetId!,
        matchId: matchId!,
        gameNumber: nextGameNum,
        server: newScore.currentServer,
        isTiebreak: playTiebreak,
        isMatchTiebreak: false,
        tiebreakTargetPoints: playTiebreak ? resolvedTargetPoints : undefined,
      };
      const snapshot = state.undoStack.at(-1);
      const resolvedSnapshot = snapshot && {
        ...snapshot,
        createdGameId: newGameId,
        previousSetId: currentSetId!,
        previousSetData: { ...(snapshot.previousSetData ?? {}), tiebreak: false },
      };

      await db.transaction('rw', [db.games, db.sets, db.points], async () => {
        await db.games.add(newGame);
        if (playTiebreak) {
          await db.sets.update(currentSetId!, { tiebreak: true });
        }
        if (resolvedSnapshot) await db.points.update(resolvedSnapshot.pointId, { undo: resolvedSnapshot });
      });

      if (playTiebreak) {
        newScore.isTiebreak = true;
        newScore.tiebreakTargetPoints = resolvedTargetPoints;
        newScore.tiebreakFirstServer = newScore.currentServer;
      } else {
        newScore.isTiebreak = false;
        newScore.tiebreakTargetPoints = undefined;
      }

      set({
        undoStack: resolvedSnapshot ? [...state.undoStack.slice(0, -1), resolvedSnapshot] : state.undoStack,
        score: newScore,
        currentGameId: newGameId,
        pointsInGame: 0,
        pendingDecision: null,
        phase: 'PLAYING',
      });
    });
  },

  resolveMatchTiebreakDecision: async (playMatchTiebreak, targetPoints = 10) => {
    if (get().role !== 'PRIMARY') return;
    return runScoringWrite(async () => {
      const state = get();
      if (state.role !== 'PRIMARY') return;
      if (state.pendingDecision !== 'MATCH_TIEBREAK') return;

    const resolvedTargetPoints = clampCount(targetPoints, 10);
    const newScore = { ...state.score };
    const { matchId } = state;
    const totalSetsPlayed = newScore.playerSets + newScore.opponentSets;
    const setNum = totalSetsPlayed + 1;
    const newSetId = uid();

    const newSet: DBSet = {
      id: newSetId,
      matchId: matchId!,
      setNumber: setNum,
      playerGames: 0,
      opponentGames: 0,
      tiebreak: playMatchTiebreak,
    };

    const newGameId = uid();
    const newGame: DBGame = {
      id: newGameId,
      setId: newSetId,
      matchId: matchId!,
      gameNumber: 1,
      server: newScore.currentServer,
      isTiebreak: playMatchTiebreak,
      isMatchTiebreak: playMatchTiebreak,
      tiebreakTargetPoints: playMatchTiebreak ? resolvedTargetPoints : undefined,
    };
    const snapshot = state.undoStack.at(-1);
    const resolvedSnapshot = snapshot && {
      ...snapshot,
      createdGameId: newGameId,
      createdSetId: newSetId,
    };

    await db.transaction('rw', [db.games, db.sets, db.points], async () => {
      await db.sets.add(newSet);
      await db.games.add(newGame);
      if (resolvedSnapshot) await db.points.update(resolvedSnapshot.pointId, { undo: resolvedSnapshot });
    });

    if (playMatchTiebreak) {
      newScore.isMatchTiebreak = true;
      newScore.isTiebreak = true;
      newScore.tiebreakTargetPoints = resolvedTargetPoints;
      newScore.tiebreakFirstServer = newScore.currentServer;
    } else {
      newScore.isMatchTiebreak = false;
      newScore.isTiebreak = false;
      newScore.tiebreakTargetPoints = undefined;
    }

    set({
      undoStack: resolvedSnapshot ? [...state.undoStack.slice(0, -1), resolvedSnapshot] : state.undoStack,
      score: newScore,
      currentSetId: newSetId,
      currentGameId: newGameId,
      pointsInGame: 0,
      setsPlayed: [...state.setsPlayed, newSet],
      pendingDecision: null,
      phase: 'PLAYING',
    });
    });
  },

  /* ---- Point metadata ---- */

  setPointNote: (note) => set({ pendingPointNote: note }),

  togglePointFlag: (flag) => {
    const current = get().pendingPointFlags;
    if (current.includes(flag)) {
      set({ pendingPointFlags: current.filter((f) => f !== flag) });
    } else {
      set({ pendingPointFlags: [...current, flag] });
    }
  },

  dismissPressurePrompt: () => set({ pressurePromptDismissed: true }),

  dismissChangeEnds: () => set({ showChangeEnds: false, changeEndsReason: undefined }),

  switchServer: () => {
    if (get().role !== 'PRIMARY') return;
    void runScoringWrite(async () => {
      const state = get();
      if (state.role !== 'PRIMARY') return;
      const { score, currentGameId, pendingDecision, phase, setup } = state;
      if (!currentGameId || pendingDecision || phase !== 'PLAYING') return;
      const currentServer = score.currentServer === 'PLAYER' ? 'OPPONENT' : 'PLAYER';
      const gameServer = score.isTiebreak
        ? (score.tiebreakFirstServer ?? currentServer)
        : currentServer;
      const updated = await db.transaction('rw', [db.games], async () =>
        db.games.update(currentGameId, { server: gameServer }),
      );
      if (!updated) {
        throw new Error('The current game could not be found.');
      }
      const correctedScore: LiveScore = { ...score, currentServer };
      set({
        score: correctedScore,
        pressureContext: setup ? detectPressureContext(correctedScore, setup) : null,
      });
    }).catch(() => undefined); // runScoringWrite already records the user-facing error.
  },

  manualChangeEnds: () => set({ showChangeEnds: true, changeEndsReason: 'Manual change of ends' }),

  /* ---- Undo ---- */

  undoLastPoint: () => runScoringWrite(async () => {
    const state = get();

    if (state.role !== 'PRIMARY') return;

    if (state.undoStack.length === 0) return;

    const snapshot = state.undoStack[state.undoStack.length - 1];
    const newStack = state.undoStack.slice(0, -1);

    await db.transaction('rw', [db.points, db.games, db.sets, db.matches, db.notes], async () => {
      await db.points.delete(snapshot.pointId);
      await db.games.update(snapshot.currentGameId, {
        server: snapshot.score.tiebreakFirstServer ?? snapshot.score.currentServer,
      });

      if (snapshot.createdGameId) {
        await db.games.delete(snapshot.createdGameId);
      }

      if (snapshot.createdSetId) {
        await db.sets.delete(snapshot.createdSetId);
      }

      if (snapshot.previousGameId) {
        await db.games.update(snapshot.previousGameId, { winner: snapshot.previousGameWinner as 'PLAYER' | 'OPPONENT' | undefined });
      }

      if (snapshot.previousSetId && snapshot.previousSetData) {
        await db.sets.update(snapshot.previousSetId, snapshot.previousSetData);
      }

      if (snapshot.previousMatchStatus && state.matchId) {
        await db.matches.update(state.matchId, {
          status: snapshot.previousMatchStatus,
          winner: undefined,
          completionReason: undefined,
        });
      }

      if (snapshot.createdGameId) {
        await db.notes.where('scopeRefId').equals(snapshot.createdGameId).delete();
      }
    });

    const pressure = state.setup
      ? detectPressureContext(snapshot.score, state.setup)
      : null;

    const restoredTotal = snapshot.score.playerPoints + snapshot.score.opponentPoints;
    const restoredCourtSide = (snapshot.score.isTiebreak || snapshot.score.isMatchTiebreak)
      ? tiebreakCourtSide(restoredTotal)
      : standardCourtSide(snapshot.pointsInGame);

    set({
      score: snapshot.score,
      pointsInGame: snapshot.pointsInGame,
      currentSetId: snapshot.currentSetId,
      currentGameId: snapshot.currentGameId,
      setsPlayed: snapshot.setsPlayed,
      phase: snapshot.phase,
      pendingDecision: snapshot.pendingDecision ?? null,
      pendingPointWinner: null,
      pendingClassification: null,
      pendingPointNote: '',
      pendingPointFlags: [],
      pressureContext: pressure,
      pressurePromptDismissed: false,
      courtSide: restoredCourtSide,
      showChangeEnds: snapshot.showChangeEnds,
      changeEndsReason: snapshot.changeEndsReason,
      undoStack: newStack,
      canUndo: newStack.length > 0,
    });
  }),

  finishMatch: async (reason = 'COMPLETED') => {
    if (get().role !== 'PRIMARY') return;
    return runScoringWrite(async () => {
      const state = get();
      if (state.role !== 'PRIMARY') return;
      if (reason === 'CANCEL') {
        if (state.matchId) {
          await db.transaction('rw', [db.matches], async () => {
            await db.matches.update(state.matchId!, {
              status: 'ABANDONED',
              completionReason: 'CANCEL',
              winner: undefined,
            });
          });
        }
        get().resetMatch();
        return;
      }

      const newScore = { ...state.score };
      const setsToWin = getSetsToWin(state.setup?.format || 'BEST_OF_3');

      if (reason === 'PLAYER_FORFEIT') {
        newScore.opponentSets = setsToWin;
        newScore.playerSets = 0;
      } else if (reason === 'OPPONENT_FORFEIT') {
        newScore.playerSets = setsToWin;
        newScore.opponentSets = 0;
      }

      if (state.matchId) {
        const winner =
          reason === 'PLAYER_FORFEIT'
            ? 'OPPONENT'
            : reason === 'OPPONENT_FORFEIT'
              ? 'PLAYER'
              : newScore.playerSets > newScore.opponentSets
                ? 'PLAYER'
                : newScore.opponentSets > newScore.playerSets
                  ? 'OPPONENT'
                  : undefined;
        await db.transaction('rw', [db.matches], async () => {
          await db.matches.update(state.matchId!, {
            status: 'COMPLETED',
            completionReason: reason,
            winner,
          });
        });
      }

      set({
        phase: 'FINISHED',
        score: newScore,
        pendingDecision: null,
        pendingPointWinner: null,
        pendingClassification: null,
        pendingPointNote: '',
        pendingPointFlags: [],
        pressureContext: null,
        showChangeEnds: false,
        changeEndsReason: undefined,
        undoStack: [],
        canUndo: false,
      });
    }, true);
  },

  resetMatch: () => {
    const state = get();
    if (state.role !== 'PRIMARY') return;
    set({
      phase: 'SETUP',
      matchId: null,
      setup: null,
      targetGames: 6,
      pendingDecision: null,
      score: { ...initialScore },
      pendingPointWinner: null,
      pendingClassification: null,
      currentSetId: null,
      currentGameId: null,
      pointsInGame: 0,
      setsPlayed: [],
      pendingPointNote: '',
      pendingPointFlags: [],
      pressureContext: null,
      pressurePromptDismissed: false,
      courtSide: 'DEUCE',
      showChangeEnds: false,
      changeEndsReason: undefined,
      undoStack: [],
      canUndo: false,
    });
  },

  /* ---- Match Suspension / Rain Delay ---- */

  suspendMatch: async () => {
    if (get().role !== 'PRIMARY') return;
    return runScoringWrite(async () => {
      const state = get();
      if (state.role !== 'PRIMARY') return;
      if (!state.matchId) return;

      await db.transaction('rw', [db.matches], async () => {
        await db.matches.update(state.matchId!, { status: 'SUSPENDED' });
      });

      set({
        phase: 'IDLE',
        matchId: null,
        setup: null,
        targetGames: 6,
        pendingDecision: null,
        score: { ...initialScore },
        pendingPointWinner: null,
        pendingClassification: null,
        currentSetId: null,
        currentGameId: null,
        pointsInGame: 0,
        setsPlayed: [],
        pendingPointNote: '',
        pendingPointFlags: [],
        pressureContext: null,
        pressurePromptDismissed: false,
        courtSide: 'DEUCE',
        showChangeEnds: false,
        changeEndsReason: undefined,
        undoStack: [],
        canUndo: false,
      });
    }, true);
  },

  /* ---- Notes ---- */

  saveGameNote: async (text) => {
    if (get().role !== 'PRIMARY') return;
    return runScoringWrite(async () => {
      const state = get();
      if (state.role !== 'PRIMARY') return;
      const cleaned = sanitizeText(text, MAX_NOTE_TEXT);
      if (!cleaned || !state.matchId || !state.currentGameId) return;

      const note: DBNote = {
        id: uid(),
        matchId: state.matchId,
        scope: 'GAME',
        scopeRefId: state.currentGameId,
        text: cleaned,
        createdAt: new Date().toISOString(),
      };
      await db.transaction('rw', [db.notes], async () => {
        await db.notes.add(note);
      });
    }, true);
  },

  saveMatchNote: async (text) => {
    if (get().role !== 'PRIMARY') return;
    return runScoringWrite(async () => {
      const state = get();
      if (state.role !== 'PRIMARY') return;
      const cleaned = sanitizeText(text, MAX_NOTE_TEXT);
      if (!cleaned || !state.matchId) return;

      const note: DBNote = {
        id: uid(),
        matchId: state.matchId,
        scope: 'MATCH',
        text: cleaned,
        createdAt: new Date().toISOString(),
      };
      await db.transaction('rw', [db.notes], async () => {
        await db.notes.add(note);
      });
    }, true);
  },

  /* ---- Sync status ---- */

  refreshSyncStatus: async () => {
    const count = await db.matches.where('synced').equals(0).count();
    set({ unsyncedCount: count });
  },

  setOnlineStatus: (online) => set({ isOnline: online }),

  /* ---- Session Recovery & Database Hydration ---- */

  recoverActiveMatch: async (matchIdToRecover?: string) => {
    const current = get();
    if (current.isRecovering || pendingScoringWrite) return false;
    if (current.phase !== 'IDLE' && current.matchId && !matchIdToRecover) {
      return true;
    }

    set({ isRecovering: true });

    try {
      const activeMatch = matchIdToRecover
        ? await db.matches.get(matchIdToRecover)
        : (await db.matches.toArray())
          .filter((match) => ['in_progress', 'in-progress'].includes(match.status.toLowerCase()))
          .sort((a, b) => b.date.localeCompare(a.date))[0];

      if (!activeMatch) {
        set({ isRecovering: false, phase: 'IDLE' });
        return false;
      }

      const targetGames = activeMatch.targetGames ?? parseTargetGames(activeMatch.format);

      const setup: MatchSetup = {
        playerName: activeMatch.playerName,
        opponentName: activeMatch.opponentName,
        format: activeMatch.format,
        surface: activeMatch.surface,
        firstServer: activeMatch.firstServer,
        targetGames,
        tiebreakProcedure: activeMatch.tiebreakProcedure || 'standard',
        thirdSetFormat: activeMatch.thirdSetFormat || 'full-set',
        scoringFormat: activeMatch.scoringFormat || 'ad',
      };

      let matchSets = await db.sets
        .where('matchId')
        .equals(activeMatch.id)
        .sortBy('setNumber');

      if (matchSets.length === 0) {
        const setId = uid();
        const gameId = uid();
        const newSet: DBSet = {
          id: setId,
          matchId: activeMatch.id,
          setNumber: 1,
          playerGames: 0,
          opponentGames: 0,
          tiebreak: false,
        };
        const newGame: DBGame = {
          id: gameId,
          setId,
          matchId: activeMatch.id,
          gameNumber: 1,
          server: activeMatch.firstServer,
          isTiebreak: false,
        };
        await db.transaction('rw', [db.sets, db.games], async () => {
          await db.sets.add(newSet);
          await db.games.add(newGame);
        });
        matchSets = [newSet];
      }

      const activeSet = matchSets.find((s) => !s.winner) || matchSets[matchSets.length - 1];

      let setGames = await db.games
        .where('setId')
        .equals(activeSet.id)
        .sortBy('gameNumber');

      if (setGames.length === 0) {
        const gameId = uid();
        const newGame: DBGame = {
          id: gameId,
          setId: activeSet.id,
          matchId: activeMatch.id,
          gameNumber: 1,
          server: activeMatch.firstServer,
          isTiebreak: activeSet.tiebreak,
        };
        await db.games.add(newGame);
        setGames = [newGame];
      }

      let activeGame = setGames.find((g) => !g.winner) || setGames[setGames.length - 1];

      const allMatchPoints = await db.points
        .where('matchId')
        .equals(activeMatch.id)
        .sortBy('pointNumber');

      let activeGamePoints = allMatchPoints.filter((p) => p.gameId === activeGame.id);

      let playerSets = matchSets.filter((s) => s.winner === 'PLAYER').length;
      let opponentSets = matchSets.filter((s) => s.winner === 'OPPONENT').length;

      const playerGames = setGames.filter((game) => game.winner === 'PLAYER').length;
      const opponentGames = setGames.filter((game) => game.winner === 'OPPONENT').length;
      const setsToWin = getSetsToWin(setup.format);
      const isFinished = activeMatch.status === 'COMPLETED' || playerSets >= setsToWin || opponentSets >= setsToWin;
      if (
        isFinished &&
        activeMatch.winner &&
        (activeMatch.completionReason === 'PLAYER_FORFEIT' ||
          activeMatch.completionReason === 'OPPONENT_FORFEIT' ||
          (activeMatch.completionReason !== 'COMPLETED' && playerSets < setsToWin && opponentSets < setsToWin))
      ) {
        playerSets = activeMatch.winner === 'PLAYER' ? setsToWin : 0;
        opponentSets = activeMatch.winner === 'OPPONENT' ? setsToWin : 0;
      }
      const decidingSetPending = !isFinished &&
        setup.thirdSetFormat === '10-point-match-tiebreak' &&
        Boolean(activeSet.winner) &&
        playerSets === opponentSets && playerSets + 1 === setsToWin;
      const setTiebreakPending = !isFinished && !activeSet.winner && Boolean(activeGame.winner) &&
        playerGames === opponentGames && playerGames === targetGames;
      const pendingDecision = decidingSetPending ? 'MATCH_TIEBREAK' : setTiebreakPending ? 'SET_TIEBREAK' : null;

      // A legacy interrupted write can leave a completed regular game with no successor.
      if (!isFinished && !pendingDecision && !activeSet.winner && activeGame.winner && !activeGame.isTiebreak) {
        const successor: DBGame = {
          id: uid(),
          setId: activeSet.id,
          matchId: activeMatch.id,
          gameNumber: activeGame.gameNumber + 1,
          server: activeGame.server === 'PLAYER' ? 'OPPONENT' : 'PLAYER',
          isTiebreak: false,
        };
        await db.games.add(successor);
        activeGame = successor;
        activeGamePoints = [];
      }

      const isTiebreak = !pendingDecision && activeGame.isTiebreak;
      // Older deciding tiebreaks were marked as tiebreaks at game one.
      const isMatchTiebreak = isTiebreak &&
        (activeGame.isMatchTiebreak ?? (activeSet.tiebreak && activeGame.gameNumber === 1));
      const playerPoints = pendingDecision ? 0 : activeGamePoints.filter((point) => point.winner === 'PLAYER').length;
      const opponentPoints = pendingDecision ? 0 : activeGamePoints.filter((point) => point.winner === 'OPPONENT').length;
      const isDeuce = !isTiebreak && playerPoints >= 3 && playerPoints === opponentPoints;
      const isAdvantage = !isTiebreak && setup.scoringFormat === 'ad' &&
        playerPoints >= 3 && opponentPoints >= 3 && Math.abs(playerPoints - opponentPoints) === 1;
      const advantage = isAdvantage ? (playerPoints > opponentPoints ? 'PLAYER' : 'OPPONENT') : undefined;
      const tiebreakFirstServer = isTiebreak ? activeGame.server : undefined;
      const currentServer = pendingDecision
        ? (activeGame.server === 'PLAYER' ? 'OPPONENT' : 'PLAYER')
        : isTiebreak
          ? tiebreakServerForPoint(playerPoints + opponentPoints, activeGame.server)
          : activeGame.server;

      const matchGames = await db.games.where('matchId').equals(activeMatch.id).toArray();
      const setOrder = new Map(matchSets.map((matchSet) => [matchSet.id, matchSet.setNumber]));
      const gameOrder = new Map(matchGames.map((game) => [
        game.id, { set: setOrder.get(game.setId) ?? 0, game: game.gameNumber },
      ]));
      const chronologicalPoints = allMatchPoints.filter((point) => gameOrder.has(point.gameId)).sort((a, b) => {
        const first = gameOrder.get(a.gameId)!;
        const second = gameOrder.get(b.gameId)!;
        return first.set - second.set || first.game - second.game || a.pointNumber - b.pointNumber;
      });
      const undoStack: UndoSnapshot[] = [];
      for (const point of chronologicalPoints) {
        if (point.undo) undoStack.push(point.undo);
        else undoStack.length = 0; // Older rows may not have reversible metadata.
      }
      if (
        isFinished &&
        (activeMatch.completionReason === 'PLAYER_FORFEIT' ||
          activeMatch.completionReason === 'OPPONENT_FORFEIT' ||
          !undoStack.at(-1)?.previousMatchStatus)
      ) {
        undoStack.length = 0;
      }

      const recoveredScore: LiveScore = {
        playerPoints,
        opponentPoints,
        playerGames: decidingSetPending ? 0 : playerGames,
        opponentGames: decidingSetPending ? 0 : opponentGames,
        playerSets,
        opponentSets,
        currentServer,
        isTiebreak,
        isMatchTiebreak,
        tiebreakTargetPoints: isTiebreak ? activeGame.tiebreakTargetPoints ?? (isMatchTiebreak ? 10 : 7) : undefined,
        isDeuce,
        advantage,
        tiebreakFirstServer,
      };

      const courtSide = (isTiebreak || isMatchTiebreak)
        ? tiebreakCourtSide(playerPoints + opponentPoints)
        : standardCourtSide(pendingDecision ? 0 : activeGamePoints.length);

      const pressureContext = detectPressureContext(recoveredScore, setup);
      const unsyncedCount = await db.matches.where('synced').equals(0).count();

      if (activeMatch.status === 'SUSPENDED') {
        await db.matches.update(activeMatch.id, { status: 'IN_PROGRESS' });
      }

      set({
        phase: isFinished ? 'FINISHED' : 'PLAYING',
        matchId: activeMatch.id,
        setup,
        targetGames,
        pendingDecision,
        score: recoveredScore,
        pendingPointWinner: null,
        pendingClassification: null,
        currentSetId: activeSet.id,
        currentGameId: activeGame.id,
        pointsInGame: pendingDecision ? 0 : activeGamePoints.length,
        setsPlayed: matchSets,
        pendingPointNote: '',
        pendingPointFlags: [],
        pressureContext,
        pressurePromptDismissed: false,
        courtSide,
        showChangeEnds: false,
        changeEndsReason: undefined,
        undoStack,
        canUndo: undoStack.length > 0,
        unsyncedCount,
        isRecovering: false,
      });

      return true;
    } catch (err) {
      console.error('Failed to recover active match:', err);
      set({ isRecovering: false });
      return false;
    }
  },

  /* ---- Display helpers ---- */

  getPointLabel: (side) => {
    const { score } = get();
    const pts = side === 'PLAYER' ? score.playerPoints : score.opponentPoints;

    if (score.isTiebreak || score.isMatchTiebreak) return String(pts);

    if (score.isDeuce && score.playerPoints === score.opponentPoints) return '40';
    if (score.advantage === side) return 'AD';
    if (score.advantage && score.advantage !== side) return '40';

    return pts <= 3 ? POINT_LABELS[pts] : '40';
  },
}));
