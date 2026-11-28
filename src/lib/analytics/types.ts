import type { DBGame, DBMatch, DBNote, DBPoint, DBSet } from '@/lib/db';
import type {
  CriticalPointFlagType,
  PlayerProfile,
  ScoringFormat,
  ThirdSetFormat,
  TiebreakProcedure,
} from '@/models/types';

export type AnalyticsMatch = Omit<DBMatch, 'format' | 'status' | 'firstServer' | 'synced'> & {
  format: string;
  status: string;
  firstServer?: DBMatch['firstServer'];
};
export type AnalyticsSet = DBSet;
export type AnalyticsGame = DBGame;
export type AnalyticsPoint = Omit<DBPoint, 'undo' | 'server'> & {
  server?: DBPoint['server'];
};
export type AnalyticsNote = DBNote;

export type AnalyticsProfileInput = Pick<
  PlayerProfile,
  'name' | 'age' | 'isMinor' | 'parentConsent'
>;

export type PlayerSide = 'PLAYER' | 'OPPONENT';

export type NormalizedMatchStatus =
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'ABANDONED'
  | 'SUSPENDED'
  | 'UNKNOWN';

export type MatchOutcome = 'WIN' | 'LOSS';

export type OutcomeSource =
  | 'MATCH_WINNER'
  | 'FORFEIT'
  | 'SET_WINNERS'
  | 'INFERRED_SETS'
  | 'UNDECIDED';

export type MatchBucket =
  | 'DECIDED_WIN'
  | 'DECIDED_LOSS'
  | 'FORFEIT_WIN'
  | 'FORFEIT_LOSS'
  | 'IN_PROGRESS'
  | 'SUSPENDED'
  | 'ABANDONED'
  | 'UNDECIDED_COMPLETED';

export type KnownPointClassification =
  | 'ACE'
  | 'WINNER'
  | 'FORCED_ERROR'
  | 'UNFORCED_ERROR'
  | 'DOUBLE_FAULT'
  | 'OPPONENT_WINNER'
  | 'OPPONENT_FORCED_ERROR';

export type NormalizedShotType =
  | 'FOREHAND'
  | 'BACKHAND'
  | 'FOREHAND_SLICE'
  | 'BACKHAND_SLICE'
  | 'FOREHAND_VOLLEY'
  | 'BACKHAND_VOLLEY'
  | 'OVERHEAD'
  | 'DROP_SHOT'
  | 'LOB'
  | 'SERVE'
  | 'VOLLEY'
  | 'SLICE'
  | 'OTHER'
  | 'UNTAGGED';

export type FlagType = CriticalPointFlagType;

export type MatchStatusFilter = 'COMPLETED_AND_ACTIVE' | 'COMPLETED_ONLY' | 'ALL';

export type DatePreset = '7D' | '30D' | '90D' | 'SEASON' | 'ALL_TIME' | 'CUSTOM';

export type SortOrder = 'newest' | 'oldest';

export interface MatchBundle {
  match: AnalyticsMatch;
  sets: AnalyticsSet[];
  games: AnalyticsGame[];
  points: AnalyticsPoint[];
  notes: AnalyticsNote[];
  rejectedRecords?: number;
}

export interface DataIntegrityReport {
  orphanedRecords: number;
  invalidAces: number;
  invalidDoubleFaults: number;
  anomalies: number;
  invalidTimestamps: number;
  warnings: string[];
}

export interface WilsonInterval {
  lower: number;
  upper: number;
  lowerPct: number;
  upperPct: number;
}

export interface ProportionStat {
  numerator: number;
  denominator: number;
  ratio: number | null;
  pct: number | null;
  ci95: WilsonInterval | null;
  lowSample: boolean;
  minSample: number;
}

export interface TwoProportionZTestResult {
  z: number | null;
  p1: number | null;
  p2: number | null;
  deltaPct: number | null;
  significant: boolean;
}

export interface SetScoreLine {
  setId: string;
  setNumber: number;
  playerGames: number;
  opponentGames: number;
  winner: PlayerSide | null;
  isTiebreak: boolean;
  isMatchTiebreak: boolean;
  tiebreakPoints: {
    player: number;
    opponent: number;
  } | null;
  displayScore: string;
  isCompleted: boolean;
}

export interface ResolvedMatchOutcome {
  matchId: string;
  rawStatus: string;
  normalizedStatus: NormalizedMatchStatus;
  completionReason: string | null;
  isDecided: boolean;
  outcome: MatchOutcome | null;
  officialWinner: PlayerSide | null;
  outcomeSource: OutcomeSource;
  isForfeit: boolean;
  isAbandoned: boolean;
  isInProgress: boolean;
  isSuspended: boolean;
  bucket: MatchBucket;
  statusLabel: string;
  setsWon: number;
  setsLost: number;
  gamesWon: number;
  gamesLost: number;
  setScoreLines: SetScoreLine[];
  scoreSummary: string;
}

export interface PressureFlags {
  isBreakPointForPlayer: boolean;
  isBreakPointAgainstPlayer: boolean;
  isNoAdDecidingPoint: boolean;
  isPlayerSetPoint: boolean;
  isOpponentSetPoint: boolean;
  isPlayerMatchPoint: boolean;
  isOpponentMatchPoint: boolean;
  isHighLeverage: boolean;
  primaryTag:
    | 'MATCH_POINT'
    | 'SET_POINT'
    | 'BREAK_POINT'
    | 'BREAK_POINT_AGAINST'
    | 'NO_AD_DECIDING'
    | null;
}

export interface TimelinePointRow {
  pointIndex: number;
  id: string;
  gameId: string;
  setId: string;
  setNumber: number;
  gameNumber: number;
  pointNumber: number;
  server: PlayerSide;
  winner: PlayerSide;
  isTiebreak: boolean;
  isMatchTiebreak: boolean;
  prePointScore: {
    playerPoints: number;
    opponentPoints: number;
    playerGames: number;
    opponentGames: number;
    playerSets: number;
    opponentSets: number;
    isDeuce: boolean;
    advantage: PlayerSide | null;
    displayScore: string;
  };
  pressure: PressureFlags;
  classificationRaw: string;
  normalizedClassification: KnownPointClassification | 'UNKNOWN';
  classificationValid: boolean;
  shotTypeRaw: string | null;
  normalizedShotType: NormalizedShotType | null;
  flags: FlagType[];
  note: string | null;
  timestamp: string;
  validTimestampMs: number | null;
  cumulativePlayerPoints: number;
  cumulativeOpponentPoints: number;
  cumulativePointDiff: number;
  gameEndedAfterPoint: boolean;
  gameWinner: PlayerSide | null;
  setEndedAfterPoint: boolean;
  setWinner: PlayerSide | null;
}

export interface SetBoundaryMarker {
  setNumber: number;
  startPointIndex: number;
  endPointIndex: number;
  pointCount: number;
  winner: PlayerSide | null;
}

export interface ReplayedGame {
  game: AnalyticsGame;
  setNumber: number;
  isTiebreak: boolean;
  isMatchTiebreak: boolean;
  startingServer: PlayerSide;
  winner: PlayerSide | null;
  points: TimelinePointRow[];
  hadBreakPointForPlayer: boolean;
  hadBreakPointAgainstPlayer: boolean;
  playerLedServeOrReturn: boolean;
  playerTrailedServing: boolean;
}

export interface MatchTimeline {
  matchId: string;
  scoringFormat: ScoringFormat;
  thirdSetFormat: ThirdSetFormat;
  tiebreakProcedure: TiebreakProcedure;
  targetGames: number;
  setsToWin: number;
  sets: AnalyticsSet[];
  games: ReplayedGame[];
  points: TimelinePointRow[];
  setBoundaries: SetBoundaryMarker[];
  integrity: DataIntegrityReport;
  spanFromFirstToLastPointMs: number | null;
}

export interface FlagCategoryBreakdown {
  flag: FlagType;
  total: number;
  won: number;
  lost: number;
  winPct: number | null;
  showWinPct: boolean;
  proportion: ProportionStat;
}

export interface FlaggedPointSummaryItem {
  pointId: string;
  setNumber: number;
  gameNumber: number;
  pointNumber: number;
  prePointDisplayScore: string;
  winner: PlayerSide;
  classificationLabel: string;
  flags: FlagType[];
  note: string | null;
}

export interface FlagSummary {
  criticalCount: number;
  importantCount: number;
  reviewCount: number;
  systemDetectedCount: number;
  totalFlaggedPoints: number;
  byFlag: Record<FlagType, FlagCategoryBreakdown>;
  items: FlaggedPointSummaryItem[];
}

export interface ChronologicalNoteItem {
  id: string;
  source: 'POINT_FIELD' | 'DB_NOTE';
  scope: 'POINT' | 'GAME' | 'MATCH';
  matchId: string;
  setNumber: number | null;
  gameNumber: number | null;
  pointNumber: number | null;
  scoreContext: string;
  text: string;
  tags: string[];
  createdAt: string | null;
  winner: PlayerSide | null;
  classificationLabel: string | null;
}

export interface QuickTagCount {
  tag: string;
  count: number;
}

export interface MatchNotesSummary {
  totalNotes: number;
  pointNotesCount: number;
  gameNotesCount: number;
  matchNotesCount: number;
  quickTagCounts: QuickTagCount[];
  items: ChronologicalNoteItem[];
}

export interface ServeReturnMetrics {
  servicePoints: ProportionStat;
  returnPoints: ProportionStat;
  serviceGamesHeld: ProportionStat;
  serviceGamesBroken: ProportionStat;
  returnGamesBroken: ProportionStat;
  returnGamesHeldAgainst: ProportionStat;
  dominanceRatio: number | null;
  dominanceRatioGated: boolean;
  playerAces: number;
  playerAceRate: ProportionStat;
  opponentAces: number;
  opponentAceRateConceded: ProportionStat;
  svcPtsClassified: number;
  retPtsClassified: number;
}

export interface ClassificationCounts {
  totalPoints: number;
  classifiedPoints: number;
  unclassifiedPoints: number;
  classificationCoveragePct: number | null;
  coverageWarning: boolean;
  partialLog: boolean;
  playerWinners: number;
  opponentWinners: number;
  playerAces: number;
  opponentAces: number;
  playerUnforcedErrors: number;
  opponentUnforcedErrors: number;
  forcedErrorsDrawn: number;
  forcedErrorsConceded: number;
  playerDoubleFaults: number;
  opponentDoubleFaults: number;
  hasDoubleFaults: boolean;
  winnerToUeRatio: number | null;
  netAggressionMargin: number;
  playerWinnerRate: ProportionStat;
  opponentWinnerRate: ProportionStat;
  playerUeRate: ProportionStat;
  opponentUeRate: ProportionStat;
  forcedErrorsDrawnRate: ProportionStat;
  forcedErrorsConcededRate: ProportionStat;
}

export interface ShotBreakdownEntry {
  shotType: NormalizedShotType;
  label: string;
  count: number;
  shareOfTaggedPct: number | null;
  ci95: WilsonInterval | null;
}

export interface ShotTypeBreakdown {
  totalWinners: number;
  taggedWinners: number;
  untaggedWinners: number;
  entries: ShotBreakdownEntry[];
  coverageNote: string | null;
}

export interface PressureMetrics {
  breakPointsCreated: ProportionStat;
  breakPointsFaced: ProportionStat;
  gameLevelBreakPointHold: ProportionStat;
  setPointsFor: ProportionStat;
  setPointsAgainst: ProportionStat;
  matchPointsFor: ProportionStat;
  matchPointsAgainst: ProportionStat;
  noAdDecidingPoints: ProportionStat;
  tiebreakPoints: ProportionStat;
  tiebreaksWon: ProportionStat;
  setTiebreaksWon: ProportionStat;
  matchTiebreaksWon: ProportionStat;
  highLeveragePoints: ProportionStat;
  neutralPoints: ProportionStat;
  clutchDeltaPct: number | null;
  clutchDeltaEligible: boolean;
}

export interface MomentumMetrics {
  maxPointWinStreak: number;
  maxPointLossStreak: number;
  maxGameWinStreak: number;
  maxGameLossStreak: number;
  leadConversion: ProportionStat;
  comebackHold: ProportionStat;
  postBreakConsolidation: ProportionStat;
  immediateBreakBack: ProportionStat;
  bounceBackAfterPlayerUe: ProportionStat;
}

export interface MatchAnalytics {
  match: AnalyticsMatch;
  displayPlayerName: string;
  normalizedOpponent: string;
  opponentKey: string;
  normalizedSurface: string;
  normalizedFormat: string;
  parsedDateMs: number | null;
  outcome: ResolvedMatchOutcome;
  timeline: MatchTimeline;
  pointsWon: number;
  pointsLost: number;
  totalPoints: number;
  totalPointsWon: ProportionStat;
  serveReturn: ServeReturnMetrics;
  classifications: ClassificationCounts;
  playerShotBreakdown: ShotTypeBreakdown;
  opponentShotBreakdown: ShotTypeBreakdown;
  pressure: PressureMetrics;
  momentum: MomentumMetrics;
  flags: FlagSummary;
  notes: MatchNotesSummary;
  integrity: DataIntegrityReport;
}

export interface AnalyticsFilter {
  statusFilter?: MatchStatusFilter;
  datePreset?: DatePreset;
  customStartDate?: string;
  customEndDate?: string;
  surface?: string;
  format?: string;
  opponent?: string;
  playerCohort?: string;
  sortOrder?: SortOrder;
  recentWindowSize?: number;
  referenceNowMs?: number;
}

export interface PlayerCohort {
  key: string;
  displayName: string;
  matchCount: number;
}

export interface SplitBucket {
  key: string;
  label: string;
  matchesCount: number;
  decidedMatchesCount: number;
  wins: number;
  losses: number;
  totalPoints: number;
  matchWinPct: ProportionStat;
  pointsWon: ProportionStat;
  servicePointsWon: ProportionStat;
  returnPointsWon: ProportionStat;
  playerUeRate: ProportionStat;
  meetsSampleGate: boolean;
}

export interface TrendMetricComparison {
  id: string;
  label: string;
  recent: ProportionStat;
  prior: ProportionStat;
  zTest: TwoProportionZTestResult;
  direction: 'UP' | 'DOWN' | 'FLAT';
  meetsGate: boolean;
}

export interface RecentVsPriorTrends {
  windowSize: number;
  recentMatchIds: string[];
  priorMatchIds: string[];
  recentMatchCount: number;
  priorMatchCount: number;
  hasEnoughMatches: boolean;
  metrics: TrendMetricComparison[];
}

export interface MatchTrendPoint {
  matchId: string;
  date: string;
  parsedDateMs: number | null;
  opponentName: string;
  statusLabel: string;
  isDecided: boolean;
  outcome: MatchOutcome | null;
  pointsWonPct: number | null;
  servicePointsWonPct: number | null;
  returnPointsWonPct: number | null;
  winnerRatePct: number | null;
  playerUeRatePct: number | null;
  winnerToUeRatio: number | null;
  winnerAndAceCount: number | null;
  playerUeCount: number | null;
  partialLog: boolean;
  totalPoints: number;
}

export interface CareerAnalytics {
  hasData: boolean;
  matchesRecorded: number;
  matchesDecided: number;
  statusBreakdown: {
    decidedWins: number;
    decidedLosses: number;
    forfeitWins: number;
    forfeitLosses: number;
    inProgressCount: number;
    suspendedCount: number;
    abandonedCount: number;
    undecidedCompletedCount: number;
  };
  matchWinPct: ProportionStat;
  setsWon: number;
  setsLost: number;
  setWinPct: ProportionStat;
  gamesWon: number;
  gamesLost: number;
  gameWinPct: ProportionStat;
  pointsWon: number;
  pointsLost: number;
  totalPoints: number;
  totalPointsWon: ProportionStat;
  serveReturn: ServeReturnMetrics;
  classifications: ClassificationCounts;
  excludedPartialLogMatchIds: string[];
  playerShotBreakdown: ShotTypeBreakdown;
  pressure: PressureMetrics;
  flags: FlagSummary;
  splits: {
    bySurface: SplitBucket[];
    byFormat: SplitBucket[];
    byOpponent: SplitBucket[];
  };
  trends: RecentVsPriorTrends;
  matchSeries: MatchTrendPoint[];
  matches: MatchAnalytics[];
  cohorts: PlayerCohort[];
  availableSurfaces: string[];
  availableFormats: string[];
  availableOpponents: { key: string; label: string }[];
  integrity: DataIntegrityReport;
}
