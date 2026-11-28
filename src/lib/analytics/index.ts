export type {
  AnalyticsFilter,
  AnalyticsGame,
  AnalyticsMatch,
  AnalyticsNote,
  AnalyticsPoint,
  AnalyticsProfileInput,
  AnalyticsSet,
  CareerAnalytics,
  ChronologicalNoteItem,
  ClassificationCounts,
  DataIntegrityReport,
  DatePreset,
  FlagCategoryBreakdown,
  FlagSummary,
  FlagType,
  FlaggedPointSummaryItem,
  KnownPointClassification,
  MatchAnalytics,
  MatchBucket,
  MatchBundle,
  MatchNotesSummary,
  MatchOutcome,
  MatchStatusFilter,
  MatchTimeline,
  MatchTrendPoint,
  MomentumMetrics,
  NormalizedMatchStatus,
  NormalizedShotType,
  OutcomeSource,
  PlayerCohort,
  PlayerSide,
  PressureFlags,
  PressureMetrics,
  ProportionStat,
  QuickTagCount,
  RecentVsPriorTrends,
  ReplayedGame,
  ResolvedMatchOutcome,
  ServeReturnMetrics,
  SetBoundaryMarker,
  SetScoreLine,
  ShotBreakdownEntry,
  ShotTypeBreakdown,
  SortOrder,
  SplitBucket,
  TimelinePointRow,
  TrendMetricComparison,
  TwoProportionZTestResult,
  WilsonInterval,
} from './types';

export {
  ALLOWED_FLAGS,
  KNOWN_CLASSIFICATIONS,
  POINT_LABELS,
  QUICK_TAGS,
  formatAnalyticsPlayerName,
  formatClassificationLabel,
  formatFormatLabel,
  formatShotTypeLabel,
  formatSurfaceLabel,
  getSetsToWin,
  isValidSide,
  normalizeFormat,
  normalizeMatchStatus,
  normalizeOpponentName,
  normalizePlayerCohortKey,
  normalizeShotType,
  normalizeSurface,
  parseTargetGames,
  parseValidTimestampMs,
  resolvePointClassification,
  sanitizeNonNegativeInt,
  sanitizeNoteText,
  tiebreakServerForPoint,
} from './rules';
export type { ClassificationResolution } from './rules';

export {
  buildProportion,
  pct,
  safeDiv,
  twoProportionZTest,
  wilsonInterval95,
} from './stats';

export {
  buildSetScoreLine,
  resolveIsMatchTiebreak,
  resolveMatchOutcome,
} from './outcome';

export { parsePointFlags, replayMatchTimeline } from './replay';

export {
  extractQuickTags,
  mergeFlagSummaries,
  summarizeMatchFlags,
  summarizeMatchNotes,
} from './notes';

export {
  buildShotTypeBreakdown,
  computeClassificationCounts,
  computeMatchAnalytics,
  computeMomentumMetrics,
  computePressureMetrics,
  computeServeReturnMetrics,
} from './matchMetrics';
export type { ComputeMatchOptions } from './matchMetrics';

export {
  computeCareerAnalytics,
  extractPlayerCohorts,
  filterMatchBundles,
} from './careerMetrics';
