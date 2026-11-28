import {
  ALLOWED_FLAGS,
  QUICK_TAGS,
  formatClassificationLabel,
  parseValidTimestampMs,
  sanitizeNoteText,
} from './rules';
import { buildProportion, pct } from './stats';
import type {
  AnalyticsNote,
  ChronologicalNoteItem,
  FlagCategoryBreakdown,
  FlagSummary,
  FlagType,
  FlaggedPointSummaryItem,
  MatchNotesSummary,
  MatchTimeline,
  QuickTagCount,
  ReplayedGame,
  TimelinePointRow,
} from './types';

function isTagBoundaryChar(ch: string | undefined): boolean {
  if (!ch) return true;
  return !/[a-zA-Z0-9_]/.test(ch);
}

export function extractQuickTags(text: string): string[] {
  if (!text) return [];
  const matched: string[] = [];
  for (const tag of QUICK_TAGS) {
    let idx = text.indexOf(tag);
    while (idx !== -1) {
      const before = idx > 0 ? text[idx - 1] : undefined;
      const after = idx + tag.length < text.length ? text[idx + tag.length] : undefined;
      if (isTagBoundaryChar(before) && isTagBoundaryChar(after)) {
        matched.push(tag);
        break;
      }
      idx = text.indexOf(tag, idx + tag.length);
    }
  }
  return matched;
}

function createEmptyFlagBreakdown(flag: FlagType): FlagCategoryBreakdown {
  return {
    flag,
    total: 0,
    won: 0,
    lost: 0,
    winPct: null,
    showWinPct: false,
    proportion: buildProportion(0, 0, 4),
  };
}

function finalizeFlagBreakdown(
  flag: FlagType,
  won: number,
  total: number,
): FlagCategoryBreakdown {
  const showWinPct = total >= 4;
  return {
    flag,
    total,
    won,
    lost: total - won,
    winPct: showWinPct ? pct(won, total) : null,
    showWinPct,
    proportion: buildProportion(won, total, 4),
  };
}

export function summarizeMatchFlags(
  points: readonly TimelinePointRow[],
): FlagSummary {
  const counts: Record<FlagType, { won: number; total: number }> = {
    CRITICAL: { won: 0, total: 0 },
    IMPORTANT: { won: 0, total: 0 },
    WORTH_REVIEWING: { won: 0, total: 0 },
    SYSTEM_DETECTED: { won: 0, total: 0 },
  };

  const items: FlaggedPointSummaryItem[] = [];

  for (const pt of points) {
    if (pt.flags.length === 0) continue;

    for (const flag of pt.flags) {
      counts[flag].total++;
      if (pt.winner === 'PLAYER') counts[flag].won++;
    }

    items.push({
      pointId: pt.id,
      setNumber: pt.setNumber,
      gameNumber: pt.gameNumber,
      pointNumber: pt.pointNumber,
      prePointDisplayScore: pt.prePointScore.displayScore,
      winner: pt.winner,
      classificationLabel: formatClassificationLabel(pt.classificationRaw),
      flags: pt.flags,
      note: pt.note,
    });
  }

  const byFlag: Record<FlagType, FlagCategoryBreakdown> = {
    CRITICAL: finalizeFlagBreakdown('CRITICAL', counts.CRITICAL.won, counts.CRITICAL.total),
    IMPORTANT: finalizeFlagBreakdown('IMPORTANT', counts.IMPORTANT.won, counts.IMPORTANT.total),
    WORTH_REVIEWING: finalizeFlagBreakdown(
      'WORTH_REVIEWING',
      counts.WORTH_REVIEWING.won,
      counts.WORTH_REVIEWING.total,
    ),
    SYSTEM_DETECTED: finalizeFlagBreakdown(
      'SYSTEM_DETECTED',
      counts.SYSTEM_DETECTED.won,
      counts.SYSTEM_DETECTED.total,
    ),
  };

  return {
    criticalCount: byFlag.CRITICAL.total,
    importantCount: byFlag.IMPORTANT.total,
    reviewCount: byFlag.WORTH_REVIEWING.total,
    systemDetectedCount: byFlag.SYSTEM_DETECTED.total,
    totalFlaggedPoints: items.length,
    byFlag,
    items,
  };
}

export function mergeFlagSummaries(
  summaries: readonly FlagSummary[],
): FlagSummary {
  const totals: Record<FlagType, { won: number; total: number }> = {
    CRITICAL: { won: 0, total: 0 },
    IMPORTANT: { won: 0, total: 0 },
    WORTH_REVIEWING: { won: 0, total: 0 },
    SYSTEM_DETECTED: { won: 0, total: 0 },
  };

  let totalFlaggedPoints = 0;
  const items: FlaggedPointSummaryItem[] = [];

  for (const summary of summaries) {
    totalFlaggedPoints += summary.totalFlaggedPoints;
    for (const flag of ALLOWED_FLAGS) {
      totals[flag].won += summary.byFlag[flag].won;
      totals[flag].total += summary.byFlag[flag].total;
    }
    for (const item of summary.items) {
      items.push(item);
    }
  }

  const byFlag: Record<FlagType, FlagCategoryBreakdown> = {
    CRITICAL: createEmptyFlagBreakdown('CRITICAL'),
    IMPORTANT: createEmptyFlagBreakdown('IMPORTANT'),
    WORTH_REVIEWING: createEmptyFlagBreakdown('WORTH_REVIEWING'),
    SYSTEM_DETECTED: createEmptyFlagBreakdown('SYSTEM_DETECTED'),
  };

  for (const flag of ALLOWED_FLAGS) {
    byFlag[flag] = finalizeFlagBreakdown(flag, totals[flag].won, totals[flag].total);
  }

  return {
    criticalCount: byFlag.CRITICAL.total,
    importantCount: byFlag.IMPORTANT.total,
    reviewCount: byFlag.WORTH_REVIEWING.total,
    systemDetectedCount: byFlag.SYSTEM_DETECTED.total,
    totalFlaggedPoints,
    byFlag,
    items,
  };
}

export function summarizeMatchNotes(
  matchId: string,
  timeline: MatchTimeline,
  dbNotes: readonly AnalyticsNote[],
): MatchNotesSummary {
  const pointById = new Map<string, TimelinePointRow>(
    timeline.points.map((pt) => [pt.id, pt]),
  );
  const gameById = new Map<string, ReplayedGame>(
    timeline.games.map((rg) => [rg.game.id, rg]),
  );

  const items: ChronologicalNoteItem[] = [];
  let pointNotesCount = 0;
  let gameNotesCount = 0;
  let matchNotesCount = 0;

  for (const pt of timeline.points) {
    const clean = sanitizeNoteText(pt.note);
    if (!clean) continue;
    pointNotesCount++;
    items.push({
      id: `point-field:${pt.id}`,
      source: 'POINT_FIELD',
      scope: 'POINT',
      matchId,
      setNumber: pt.setNumber,
      gameNumber: pt.gameNumber,
      pointNumber: pt.pointNumber,
      scoreContext: `Set ${pt.setNumber}, G${pt.gameNumber}, ${pt.prePointScore.displayScore}`,
      text: clean,
      tags: extractQuickTags(clean),
      createdAt: pt.timestamp || null,
      winner: pt.winner,
      classificationLabel: formatClassificationLabel(pt.classificationRaw),
    });
  }

  for (const note of dbNotes) {
    if (note.matchId !== matchId) continue;
    const clean = sanitizeNoteText(note.text);
    if (!clean) continue;

    if (note.scope === 'POINT') {
      pointNotesCount++;
      const pt = note.scopeRefId ? pointById.get(note.scopeRefId) : undefined;
      items.push({
        id: note.id,
        source: 'DB_NOTE',
        scope: 'POINT',
        matchId,
        setNumber: pt ? pt.setNumber : null,
        gameNumber: pt ? pt.gameNumber : null,
        pointNumber: pt ? pt.pointNumber : null,
        scoreContext: pt
          ? `Set ${pt.setNumber}, G${pt.gameNumber}, ${pt.prePointScore.displayScore}`
          : 'Point Note',
        text: clean,
        tags: extractQuickTags(clean),
        createdAt: note.createdAt || null,
        winner: pt ? pt.winner : null,
        classificationLabel: pt
          ? formatClassificationLabel(pt.classificationRaw)
          : 'Point Note',
      });
    } else if (note.scope === 'GAME') {
      gameNotesCount++;
      const rg = note.scopeRefId ? gameById.get(note.scopeRefId) : undefined;
      items.push({
        id: note.id,
        source: 'DB_NOTE',
        scope: 'GAME',
        matchId,
        setNumber: rg ? rg.setNumber : null,
        gameNumber: rg ? rg.game.gameNumber : null,
        pointNumber: null,
        scoreContext: rg
          ? `Set ${rg.setNumber}, G${rg.game.gameNumber}`
          : 'Game Note',
        text: clean,
        tags: extractQuickTags(clean),
        createdAt: note.createdAt || null,
        winner: rg ? rg.winner : null,
        classificationLabel: 'Game Note',
      });
    } else {
      matchNotesCount++;
      items.push({
        id: note.id,
        source: 'DB_NOTE',
        scope: 'MATCH',
        matchId,
        setNumber: null,
        gameNumber: null,
        pointNumber: null,
        scoreContext: 'Match Note',
        text: clean,
        tags: extractQuickTags(clean),
        createdAt: note.createdAt || null,
        winner: null,
        classificationLabel: 'Match Note',
      });
    }
  }

  items.sort((a, b) => {
    const aAnchored = a.setNumber !== null && a.gameNumber !== null;
    const bAnchored = b.setNumber !== null && b.gameNumber !== null;
    if (aAnchored && !bAnchored) return -1;
    if (!aAnchored && bAnchored) return 1;

    if (aAnchored && bAnchored) {
      const setDiff = (a.setNumber ?? 0) - (b.setNumber ?? 0);
      if (setDiff !== 0) return setDiff;
      const gameDiff = (a.gameNumber ?? 0) - (b.gameNumber ?? 0);
      if (gameDiff !== 0) return gameDiff;
      const ptDiff = (a.pointNumber ?? 0) - (b.pointNumber ?? 0);
      if (ptDiff !== 0) return ptDiff;
    }

    const ta = parseValidTimestampMs(a.createdAt) ?? Number.POSITIVE_INFINITY;
    const tb = parseValidTimestampMs(b.createdAt) ?? Number.POSITIVE_INFINITY;
    if (ta !== tb) return ta - tb;
    return a.id.localeCompare(b.id);
  });

  const tagMap = new Map<string, number>();
  for (const item of items) {
    for (const tag of item.tags) {
      tagMap.set(tag, (tagMap.get(tag) ?? 0) + 1);
    }
  }

  const quickTagCounts: QuickTagCount[] = [...tagMap.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));

  return {
    totalNotes: items.length,
    pointNotesCount,
    gameNotesCount,
    matchNotesCount,
    quickTagCounts,
    items,
  };
}
