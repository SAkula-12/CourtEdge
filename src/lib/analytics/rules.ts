import { formatDisplayName, hasEligibleAdultAge } from '@/lib/privacy';
import type {
  AnalyticsProfileInput,
  FlagType,
  KnownPointClassification,
  NormalizedMatchStatus,
  NormalizedShotType,
  PlayerSide,
} from './types';

export const POINT_LABELS = ['0', '15', '30', '40'] as const;

export const QUICK_TAGS = [
  '#ForehandMiss',
  '#DeepReturn',
  '#DoubleFault',
  '#NetApproach',
  '#Winner',
  '#UnforcedError',
] as const;

export const ALLOWED_FLAGS: readonly FlagType[] = [
  'CRITICAL',
  'IMPORTANT',
  'WORTH_REVIEWING',
  'SYSTEM_DETECTED',
];

export const KNOWN_CLASSIFICATIONS: ReadonlySet<KnownPointClassification> = new Set([
  'ACE',
  'WINNER',
  'FORCED_ERROR',
  'UNFORCED_ERROR',
  'DOUBLE_FAULT',
  'OPPONENT_WINNER',
  'OPPONENT_FORCED_ERROR',
]);

const SHOT_TYPE_LABELS: Readonly<Record<NormalizedShotType, string>> = {
  FOREHAND: 'Forehand',
  BACKHAND: 'Backhand',
  FOREHAND_SLICE: 'Forehand Slice',
  BACKHAND_SLICE: 'Backhand Slice',
  FOREHAND_VOLLEY: 'Forehand Volley',
  BACKHAND_VOLLEY: 'Backhand Volley',
  OVERHEAD: 'Overhead',
  DROP_SHOT: 'Drop Shot',
  LOB: 'Lob',
  SERVE: 'Serve',
  VOLLEY: 'Volley',
  SLICE: 'Slice',
  OTHER: 'Other',
  UNTAGGED: 'Untagged',
};

const CANONICAL_SHOT_TYPES: ReadonlySet<NormalizedShotType> = new Set([
  'FOREHAND',
  'BACKHAND',
  'FOREHAND_SLICE',
  'BACKHAND_SLICE',
  'FOREHAND_VOLLEY',
  'BACKHAND_VOLLEY',
  'OVERHEAD',
  'DROP_SHOT',
  'LOB',
  'SERVE',
  'VOLLEY',
  'SLICE',
  'OTHER',
]);

export function isValidSide(value: unknown): value is PlayerSide {
  return value === 'PLAYER' || value === 'OPPONENT';
}

export function formatAnalyticsPlayerName(
  matchPlayerName: string,
  profile?: AnalyticsProfileInput | null,
): string {
  const cleanedMatchName = typeof matchPlayerName === 'string' ? matchPlayerName.trim() : '';
  const profileName = typeof profile?.name === 'string' ? profile.name.trim() : '';
  const candidateName = cleanedMatchName || profileName;
  if (!candidateName) return 'Player';

  if (
    profile && cleanedMatchName && profileName && hasEligibleAdultAge(profile.age) &&
    normalizePlayerCohortKey(cleanedMatchName) === normalizePlayerCohortKey(profileName)
  ) {
    return formatDisplayName({
      name: candidateName,
      age: profile.age,
      isMinor: profile.isMinor,
      parentConsent: profile.parentConsent,
    });
  }

  return formatDisplayName({
    name: candidateName,
    age: undefined,
    isMinor: true,
    parentConsent: profile?.parentConsent,
  });
}

export function normalizePlayerCohortKey(playerName: unknown): string {
  if (typeof playerName !== 'string') return 'player';
  const cleaned = playerName.trim().replace(/\s+/g, ' ').toLowerCase();
  return cleaned || 'player';
}

export function normalizeOpponentName(raw: unknown): { key: string; label: string } {
  if (typeof raw !== 'string') {
    return { key: 'opponent', label: 'Opponent' };
  }
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return { key: 'opponent', label: 'Opponent' };
  }
  return {
    key: cleaned.toLowerCase(),
    label: cleaned,
  };
}

function toTitleCase(input: string): string {
  return input
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function normalizeSurface(raw: unknown): string {
  if (typeof raw !== 'string') return 'UNSPECIFIED';
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'UNSPECIFIED';

  const upper = cleaned.toUpperCase();
  if (upper === 'HARD' || upper === 'CLAY' || upper === 'GRASS' || upper === 'CARPET') {
    return upper;
  }

  return toTitleCase(cleaned);
}

export function normalizeFormat(raw: unknown): string {
  if (typeof raw !== 'string') return 'UNSPECIFIED';
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'UNSPECIFIED';

  const upper = cleaned.toUpperCase().replace(/[\s-]+/g, '_');
  if (upper === 'BEST_OF_1' || upper === 'BEST_OF_3' || upper === 'BEST_OF_5') {
    return upper;
  }

  return cleaned;
}

export function formatSurfaceLabel(normalized: string): string {
  if (normalized === 'UNSPECIFIED') return 'Unspecified';
  if (normalized === 'HARD') return 'Hard';
  if (normalized === 'CLAY') return 'Clay';
  if (normalized === 'GRASS') return 'Grass';
  if (normalized === 'CARPET') return 'Carpet';
  return normalized;
}

export function formatFormatLabel(normalized: string): string {
  if (normalized === 'UNSPECIFIED') return 'Unspecified';
  if (normalized === 'BEST_OF_1') return 'Best of 1';
  if (normalized === 'BEST_OF_3') return 'Best of 3';
  if (normalized === 'BEST_OF_5') return 'Best of 5';
  return normalized;
}

export function normalizeMatchStatus(status: unknown): NormalizedMatchStatus {
  if (typeof status !== 'string') return 'UNKNOWN';
  const upper = status.trim().toUpperCase().replace(/-/g, '_');
  if (upper === 'IN_PROGRESS') return 'IN_PROGRESS';
  if (upper === 'COMPLETED') return 'COMPLETED';
  if (upper === 'ABANDONED') return 'ABANDONED';
  if (upper === 'SUSPENDED') return 'SUSPENDED';
  return 'UNKNOWN';
}

export function getSetsToWin(format: string): number {
  if (format === 'BEST_OF_1') return 1;
  if (format === 'BEST_OF_3') return 2;
  if (format === 'BEST_OF_5') return 3;

  const match = format.match(/best[ _-]+of[ _-]+(\d+)|(\d+)\s+sets?\b/i);
  if (!match && /\d+\s*(?:[-_ ]\s*)?(?:games?\b|game_|pro\b)/i.test(format)) return 1;
  if (match) {
    const totalSets = parseInt(match[1] ?? match[2], 10);
    if (totalSets > 0) return Math.ceil(totalSets / 2);
  }
  return 2;
}

export function parseTargetGames(format: string): number {
  if (!format) return 6;
  const trimmed = format.trim();
  const lower = trimmed.toLowerCase();

  if (lower === 'best_of_1' || lower === 'best_of_3' || lower === 'best_of_5') {
    return 6;
  }

  if (
    lower.includes('8-game') ||
    lower.includes('8 game') ||
    lower.includes('8pro') ||
    lower.includes('8 pro') ||
    lower === '8_game_pro_set'
  ) {
    return 8;
  }

  const gameMatch = lower.match(/(\d+)\s*(?:-|game|games|pro|short|set)/i);
  if (gameMatch) {
    const parsed = parseInt(gameMatch[1], 10);
    if (parsed > 0) return parsed;
  }

  if (!lower.includes('best of') && !lower.includes('best_of')) {
    const numberMatch = lower.match(/(\d+)/);
    if (numberMatch) {
      const parsed = parseInt(numberMatch[1], 10);
      if (parsed > 0) return parsed;
    }
  }

  return 6;
}

export function tiebreakServerForPoint(
  totalPoints: number,
  firstServer: PlayerSide,
): PlayerSide {
  const other: PlayerSide = firstServer === 'PLAYER' ? 'OPPONENT' : 'PLAYER';
  if (totalPoints <= 0) return firstServer;
  const groupIndex = Math.floor((totalPoints - 1) / 2);
  return groupIndex % 2 === 0 ? other : firstServer;
}

export interface ClassificationResolution {
  normalized: KnownPointClassification | 'UNKNOWN';
  valid: boolean;
  invalidAce: boolean;
  invalidDoubleFault: boolean;
  anomaly: boolean;
}

export function resolvePointClassification(
  classification: unknown,
  server: PlayerSide,
  winner: PlayerSide,
): ClassificationResolution {
  if (typeof classification !== 'string') {
    return {
      normalized: 'UNKNOWN',
      valid: false,
      invalidAce: false,
      invalidDoubleFault: false,
      anomaly: false,
    };
  }

  const upper = classification.trim().toUpperCase();
  if (!upper) {
    return {
      normalized: 'UNKNOWN',
      valid: false,
      invalidAce: false,
      invalidDoubleFault: false,
      anomaly: false,
    };
  }

  if (upper === 'ACE') {
    if (winner === server) {
      return {
        normalized: 'ACE',
        valid: true,
        invalidAce: false,
        invalidDoubleFault: false,
        anomaly: false,
      };
    }
    return {
      normalized: 'UNKNOWN',
      valid: false,
      invalidAce: true,
      invalidDoubleFault: false,
      anomaly: false,
    };
  }

  if (upper === 'DOUBLE_FAULT') {
    if (winner !== server) {
      return {
        normalized: 'DOUBLE_FAULT',
        valid: true,
        invalidAce: false,
        invalidDoubleFault: false,
        anomaly: false,
      };
    }
    return {
      normalized: 'UNKNOWN',
      valid: false,
      invalidAce: false,
      invalidDoubleFault: true,
      anomaly: false,
    };
  }

  if (upper === 'OPPONENT_WINNER') {
    if (winner === 'OPPONENT') {
      return {
        normalized: 'OPPONENT_WINNER',
        valid: true,
        invalidAce: false,
        invalidDoubleFault: false,
        anomaly: false,
      };
    }
    return {
      normalized: 'UNKNOWN',
      valid: false,
      invalidAce: false,
      invalidDoubleFault: false,
      anomaly: true,
    };
  }

  if (upper === 'OPPONENT_FORCED_ERROR') {
    if (winner === 'PLAYER') {
      return {
        normalized: 'OPPONENT_FORCED_ERROR',
        valid: true,
        invalidAce: false,
        invalidDoubleFault: false,
        anomaly: false,
      };
    }
    // Preserve winner polarity for corrupted legacy OPPONENT_FORCED_ERROR rows.
    return {
      normalized: 'FORCED_ERROR',
      valid: true,
      invalidAce: false,
      invalidDoubleFault: false,
      anomaly: true,
    };
  }

  if (upper === 'WINNER' || upper === 'FORCED_ERROR' || upper === 'UNFORCED_ERROR') {
    return {
      normalized: upper,
      valid: true,
      invalidAce: false,
      invalidDoubleFault: false,
      anomaly: false,
    };
  }

  return {
    normalized: 'UNKNOWN',
    valid: false,
    invalidAce: false,
    invalidDoubleFault: false,
    anomaly: false,
  };
}

export function normalizeShotType(shotType: unknown): NormalizedShotType {
  if (typeof shotType !== 'string') return 'UNTAGGED';
  const upper = shotType.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (!upper) return 'UNTAGGED';
  if (CANONICAL_SHOT_TYPES.has(upper as NormalizedShotType)) {
    return upper as NormalizedShotType;
  }
  return 'OTHER';
}

export function formatShotTypeLabel(shotType: NormalizedShotType): string {
  return SHOT_TYPE_LABELS[shotType];
}

export function formatClassificationLabel(cls: string): string {
  if (!cls) return 'Point';
  return cls
    .trim()
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function sanitizeNoteText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '')
    .trim();
}

export function parseValidTimestampMs(ts: unknown): number | null {
  if (typeof ts !== 'string' || !ts.trim()) return null;
  const ms = Date.parse(ts);
  return Number.isFinite(ms) ? ms : null;
}

export function sanitizeNonNegativeInt(
  value: unknown,
  fallback = 0,
): { value: number; valid: boolean } {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return { value: Math.floor(value), valid: true };
  }
  return { value: fallback, valid: false };
}
