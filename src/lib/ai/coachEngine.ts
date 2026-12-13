import type { CareerAnalytics, MatchAnalytics, ProportionStat } from '../analytics/types';

export type CoachSeverity = 'strength' | 'watch' | 'priority';
export type CoachChartType = 'trajectory' | 'momentum' | 'clutch' | 'shotProfile' | 'trainingPlan' | 'overallPlayer' | 'overallMatch';
export type DrillFocus = 'Serve' | 'Return' | 'Pressure/Clutch' | 'Momentum/Pacing' | 'Net/Aggression';

export interface CoachDrill {
  id: string;
  title: string;
  durationMin: number;
  focus: DrillFocus;
  instructions: string;
  targetMetric: string;
}

export interface CoachInsight {
  id: string;
  chartType: CoachChartType;
  headline: string;
  severity: CoachSeverity;
  evidence: string[];
  tacticalCue: string;
  recommendedDrill: CoachDrill;
}

export interface TrainingPlan {
  summary: string;
  sampleNote: string | null;
  priorities: CoachInsight[];
  drillLibrary: CoachDrill[];
}

export const DRILL_LIBRARY: CoachDrill[] = [
  {
    id: 'serve-plus-one-targets',
    title: 'Serve +1 Cone Targets',
    durationMin: 15,
    focus: 'Serve',
    instructions: 'Hit 20 first serves to body/T and backhand corners, then attack the next ball crosscourt with 70% margin.',
    targetMetric: 'Serve points won >= 60%',
  },
  {
    id: 'deep-middle-return-reset',
    title: 'Deep-Middle Return Reset',
    durationMin: 15,
    focus: 'Return',
    instructions: 'Block or drive 24 returns deep through the center hash to neutralize the server’s first strike.',
    targetMetric: 'Return points won >= 42%',
  },
  {
    id: 'thirty-all-pressure-games',
    title: '30-All & Break-Point Games',
    durationMin: 20,
    focus: 'Pressure/Clutch',
    instructions: 'Play 10-point tiebreaks starting every game at 30-30 with one first-serve-or-grind rule.',
    targetMetric: 'Clutch delta >= 0.0 pp',
  },
  {
    id: 'two-point-reset-routine',
    title: 'Between-Point Reset & Consolidation',
    durationMin: 12,
    focus: 'Momentum/Pacing',
    instructions: 'Play 3-game mini-sets where every break must be followed by a 75% first-serve hold game using a 15s towel/breath routine.',
    targetMetric: 'Post-break hold >= 65% & max loss streak <= 4',
  },
  {
    id: 'three-ball-net-finish',
    title: 'Approach + Volley Finish',
    durationMin: 15,
    focus: 'Net/Aggression',
    instructions: 'Feed a short mid-court ball, hit a deep heavy approach, and finish with a crisp first volley or overhead.',
    targetMetric: 'Net aggression margin > 0',
  },
];

function drillById(id: string): CoachDrill {
  return DRILL_LIBRARY.find((d) => d.id === id) ?? DRILL_LIBRARY[0];
}

function fmtPct(stat: ProportionStat): string {
  if (stat.denominator === 0 || stat.pct === null) return '— (0/0)';
  return `${stat.pct.toFixed(1)}% (${stat.numerator}/${stat.denominator})`;
}

export function generateTrajectoryInsight(trendsData: CareerAnalytics): CoachInsight {
  if (!trendsData.hasData || trendsData.matchesRecorded === 0) {
    return {
      id: 'trajectory-empty',
      chartType: 'trajectory',
      headline: 'Log your first match to unlock trajectory coaching',
      severity: 'watch',
      evidence: ['0 recorded matches in the current scope.'],
      tacticalCue: 'Start a match in GameTime and tag point outcomes to build your baseline.',
      recommendedDrill: drillById('serve-plus-one-targets'),
    };
  }

  if (trendsData.matchesRecorded === 1 || trendsData.totalPoints < 15) {
    return {
      id: 'trajectory-low-sample',
      chartType: 'trajectory',
      headline: 'Early baseline: keep logging matches for rolling trends',
      severity: 'watch',
      evidence: [
        `Matches in scope: ${trendsData.matchesRecorded}`,
        `Total points logged: ${trendsData.totalPoints} (${fmtPct(trendsData.totalPointsWon)} won)`,
      ],
      tacticalCue: 'Focus on consistent first-serve percentage and deep middle returns while your sample grows.',
      recommendedDrill: drillById('deep-middle-return-reset'),
    };
  }

  const totalMetric = trendsData.trends.metrics.find((m) => m.id === 'total_points');
  const serveMetric = trendsData.trends.metrics.find((m) => m.id === 'service_points');
  const returnMetric = trendsData.trends.metrics.find((m) => m.id === 'return_points');

  const surfaces = trendsData.splits.bySurface.filter((s) => s.pointsWon.pct !== null);
  const sortedSurfaces = [...surfaces].sort((a, b) => (b.pointsWon.pct ?? 0) - (a.pointsWon.pct ?? 0));
  const bestSurface = sortedSurfaces[0];
  const worstSurface = sortedSurfaces.length > 1 ? sortedSurfaces.at(-1) : undefined;

  const evidence: string[] = [
    `Total points won: ${fmtPct(trendsData.totalPointsWon)}`,
    `Serve: ${fmtPct(trendsData.serveReturn.servicePoints)} · Return: ${fmtPct(trendsData.serveReturn.returnPoints)}`,
  ];
  if (trendsData.serveReturn.dominanceRatioGated && trendsData.serveReturn.dominanceRatio !== null) {
    evidence.push(`Dominance ratio: ${trendsData.serveReturn.dominanceRatio.toFixed(2)}`);
  }
  if (totalMetric?.zTest.deltaPct !== null && totalMetric?.zTest.deltaPct !== undefined) {
    const sign = totalMetric.zTest.deltaPct > 0 ? '+' : '';
    evidence.push(`Recent vs. prior shift: ${sign}${totalMetric.zTest.deltaPct.toFixed(1)} pp`);
  }
  if (bestSurface && worstSurface && bestSurface.key !== worstSurface.key) {
    evidence.push(
      `Strongest surface: ${bestSurface.label} (${bestSurface.pointsWon.pct?.toFixed(1)}%) vs. ${worstSurface.label} (${worstSurface.pointsWon.pct?.toFixed(1)}%)`
    );
  }

  const returnPct = trendsData.serveReturn.returnPoints.pct ?? 0;
  const servePct = trendsData.serveReturn.servicePoints.pct ?? 0;
  const dropping = totalMetric?.meetsGate && totalMetric.direction === 'DOWN';
  const rising = totalMetric?.meetsGate && totalMetric.direction === 'UP';

  if (dropping || (serveMetric?.direction === 'DOWN' && serveMetric.meetsGate)) {
    return {
      id: 'trajectory-dip',
      chartType: 'trajectory',
      headline: 'Recent baseline dipped — tighten first-strike margins',
      severity: 'priority',
      evidence,
      tacticalCue: 'Raise first-serve percentage to 65%+ and aim 2 meters inside the lines on neutral rallies.',
      recommendedDrill: drillById('serve-plus-one-targets'),
    };
  }

  if (returnPct < 38 || (returnMetric?.direction === 'DOWN' && returnMetric.meetsGate)) {
    return {
      id: 'trajectory-return-watch',
      chartType: 'trajectory',
      headline: 'Return games are limiting your overall point share',
      severity: 'watch',
      evidence,
      tacticalCue: 'Step inside on second serves and send first-strike returns deep through the middle.',
      recommendedDrill: drillById('deep-middle-return-reset'),
    };
  }

  return {
    id: 'trajectory-solid',
    chartType: 'trajectory',
    headline: rising ? 'Upward trajectory across recent matches' : 'Steady point-share baseline across matches',
    severity: servePct >= 58 && returnPct >= 40 ? 'strength' : 'watch',
    evidence,
    tacticalCue: 'Keep pairing high-percentage body/T serves with deep neutral returns to protect your dominance ratio.',
    recommendedDrill: servePct < returnPct + 12 ? drillById('serve-plus-one-targets') : drillById('deep-middle-return-reset'),
  };
}

export function generateMomentumInsight(matchDetailData: MatchAnalytics | null): CoachInsight {
  if (!matchDetailData || matchDetailData.totalPoints < 15) {
    return {
      id: 'momentum-low-sample',
      chartType: 'momentum',
      headline: 'Log at least 15 points for momentum run analysis',
      severity: 'watch',
      evidence: [`Logged points: ${matchDetailData?.totalPoints ?? 0}`],
      tacticalCue: 'Continue scoring points in GameTime to reveal run streaks and post-break holds.',
      recommendedDrill: drillById('two-point-reset-routine'),
    };
  }

  const m = matchDetailData.momentum;
  const pts = matchDetailData.timeline.points;
  const setSummaries = matchDetailData.timeline.setBoundaries
    .filter((b) => b.pointCount > 0)
    .map((b) => {
      const start = pts[b.startPointIndex - 1]?.cumulativePointDiff ?? 0;
      const end = pts[b.endPointIndex]?.cumulativePointDiff ?? start;
      const diff = end - start;
      return `Set ${b.setNumber}: ${diff > 0 ? `+${diff}` : diff}`;
    });

  const tb = matchDetailData.pressure.tiebreakPoints;
  const evidence: string[] = [
    `Best positive run: +${m.maxPointWinStreak} pts · Largest negative run: −${m.maxPointLossStreak} pts`,
    `Post-break holds: ${fmtPct(m.postBreakConsolidation)} · Immediate break-backs: ${fmtPct(m.immediateBreakBack)}`,
  ];
  if (setSummaries.length > 0) evidence.push(`Set point differentials: ${setSummaries.join(', ')}`);
  if (tb.denominator > 0) evidence.push(`Tiebreak points won: ${fmtPct(tb)}`);

  if (m.maxPointLossStreak >= 6 || (m.postBreakConsolidation.denominator > 0 && (m.postBreakConsolidation.pct ?? 100) < 50)) {
    return {
      id: 'momentum-leak',
      chartType: 'momentum',
      headline: 'Stop momentum swings before they compound into multi-game runs',
      severity: 'priority',
      evidence,
      tacticalCue: 'After losing 3 straight points or right after breaking serve, slow down to 20s and play a high-margin body serve.',
      recommendedDrill: drillById('two-point-reset-routine'),
    };
  }

  return {
    id: 'momentum-steady',
    chartType: 'momentum',
    headline: m.maxPointWinStreak >= 5 ? 'Strong momentum surges with controlled resets' : 'Balanced point-to-point pacing',
    severity: m.maxPointWinStreak >= m.maxPointLossStreak ? 'strength' : 'watch',
    evidence,
    tacticalCue: 'Protect the first two points of the game immediately following a break of serve.',
    recommendedDrill: drillById('two-point-reset-routine'),
  };
}

export function generateClutchInsight(matchDetailData: MatchAnalytics | null): CoachInsight {
  if (!matchDetailData || matchDetailData.totalPoints < 15) {
    return {
      id: 'clutch-low-sample',
      chartType: 'clutch',
      headline: 'Not enough points yet to evaluate pressure performance',
      severity: 'watch',
      evidence: [`Logged points: ${matchDetailData?.totalPoints ?? 0}`],
      tacticalCue: 'Keep logging points; clutch delta requires at least 10 high-leverage and 10 neutral points.',
      recommendedDrill: drillById('thirty-all-pressure-games'),
    };
  }

  const p = matchDetailData.pressure;
  const highPts = matchDetailData.timeline.points.filter((pt) => pt.pressure.isHighLeverage || pt.flags.includes('CRITICAL'));
  const criticalUes = highPts.filter(
    (pt) => pt.normalizedClassification === 'UNFORCED_ERROR' || pt.normalizedClassification === 'DOUBLE_FAULT'
  ).length;
  const criticalUeRate = highPts.length > 0 ? (criticalUes / highPts.length) * 100 : null;

  const evidence: string[] = [
    `High-leverage: ${fmtPct(p.highLeveragePoints)} · Neutral: ${fmtPct(p.neutralPoints)}`,
    `Break points converted: ${fmtPct(p.breakPointsCreated)} · Saved: ${fmtPct(p.breakPointsFaced)}`,
  ];
  if (p.clutchDeltaEligible && p.clutchDeltaPct !== null) {
    const sign = p.clutchDeltaPct > 0 ? '+' : '';
    evidence.push(`Clutch delta: ${sign}${p.clutchDeltaPct.toFixed(1)} pp`);
  } else {
    evidence.push('Clutch delta gated: needs >= 10 high-leverage and >= 10 neutral points');
  }
  if (criticalUeRate !== null) {
    evidence.push(`Unforced errors on critical/high-leverage points: ${criticalUes}/${highPts.length} (${criticalUeRate.toFixed(1)}%)`);
  }

  if (
    (p.clutchDeltaEligible && (p.clutchDeltaPct ?? 0) <= -8) ||
    (criticalUeRate !== null && criticalUeRate >= 35)
  ) {
    return {
      id: 'clutch-priority',
      chartType: 'clutch',
      headline: 'Unforced errors are spiking on high-leverage points',
      severity: 'priority',
      evidence,
      tacticalCue: 'On break points and 30-30, pick your highest-percentage crosscourt target and add spin over the net.',
      recommendedDrill: drillById('thirty-all-pressure-games'),
    };
  }

  if (p.clutchDeltaEligible && (p.clutchDeltaPct ?? 0) >= 5) {
    return {
      id: 'clutch-strength',
      chartType: 'clutch',
      headline: 'Positive clutch delta — you elevate under pressure',
      severity: 'strength',
      evidence,
      tacticalCue: 'Trust your first-serve pattern on break points and keep committing to your primary weapon.',
      recommendedDrill: drillById('thirty-all-pressure-games'),
    };
  }

  return {
    id: 'clutch-watch',
    chartType: 'clutch',
    headline: 'Keep pressure-point execution disciplined',
    severity: 'watch',
    evidence,
    tacticalCue: 'Commit to a clear serve+1 or return-deep-middle script before stepping to the line on big points.',
    recommendedDrill: drillById('thirty-all-pressure-games'),
  };
}

export function generateShotProfileInsight(matchDetailData: MatchAnalytics | null): CoachInsight {
  if (!matchDetailData || matchDetailData.totalPoints < 15 || matchDetailData.classifications.classifiedPoints === 0) {
    return {
      id: 'shot-low-sample',
      chartType: 'shotProfile',
      headline: 'Log classified outcomes to unlock shot-profile coaching',
      severity: 'watch',
      evidence: [
        `Points: ${matchDetailData?.totalPoints ?? 0} · Classified: ${matchDetailData?.classifications.classifiedPoints ?? 0}`,
      ],
      tacticalCue: 'Tag winners and unforced errors in GameTime to track aggression vs. leakage.',
      recommendedDrill: drillById('three-ball-net-finish'),
    };
  }

  const c = matchDetailData.classifications;
  const topShot = matchDetailData.playerShotBreakdown.entries
    .filter((s) => s.shotType !== 'UNTAGGED' && s.count > 0)
    .sort((a, b) => b.count - a.count)[0];

  const netTypes = new Set(['VOLLEY', 'FOREHAND_VOLLEY', 'BACKHAND_VOLLEY', 'OVERHEAD', 'DROP_SHOT']);
  const netWinners = matchDetailData.playerShotBreakdown.entries
    .filter((s) => netTypes.has(s.shotType))
    .reduce((sum, s) => sum + s.count, 0);

  const earned = c.playerWinners + c.playerAces + c.forcedErrorsDrawn;
  const gifted = c.playerUnforcedErrors + c.playerDoubleFaults;

  const evidence: string[] = [
    `Earned points: ${earned} vs. Errors gifted: ${gifted} (Net margin: ${c.netAggressionMargin > 0 ? `+${c.netAggressionMargin}` : c.netAggressionMargin})`,
    `Winner-to-UE ratio: ${c.winnerToUeRatio !== null ? c.winnerToUeRatio.toFixed(2) : '—'}`,
  ];
  if (topShot) {
    evidence.push(`Dominant weapon: ${topShot.label} (${topShot.count} winners, ${topShot.shareOfTaggedPct?.toFixed(1) ?? '0.0'}%)`);
  }
  if (netWinners > 0) {
    evidence.push(`Net/touch winners (volley/overhead/drop): ${netWinners}`);
  }

  if (c.netAggressionMargin < 0 || (c.winnerToUeRatio !== null && c.winnerToUeRatio < 0.7)) {
    return {
      id: 'shot-leakage-priority',
      chartType: 'shotProfile',
      headline: 'Errors gifted are outweighing earned points',
      severity: 'priority',
      evidence,
      tacticalCue: 'Build points with heavy crosscourt groundstrokes and only pull the trigger when inside the baseline.',
      recommendedDrill: drillById('three-ball-net-finish'),
    };
  }

  return {
    id: 'shot-aggression-strength',
    chartType: 'shotProfile',
    headline: topShot ? `${topShot.label} is driving positive aggression` : 'Positive earned-to-error balance',
    severity: c.netAggressionMargin >= 3 ? 'strength' : 'watch',
    evidence,
    tacticalCue: 'Look to follow your strongest groundstroke forward to finish short balls at net.',
    recommendedDrill: drillById('three-ball-net-finish'),
  };
}

export function generateTrainingPlan(allMatchesData: CareerAnalytics): TrainingPlan {
  const completed = allMatchesData.matches.filter((m) => m.outcome.normalizedStatus === 'COMPLETED');
  if (!allMatchesData.hasData || completed.length === 0 || allMatchesData.totalPoints < 15) {
    const fallback = generateTrajectoryInsight(allMatchesData);
    return {
      summary: 'Complete at least one match with 15+ logged points to unlock a personalized 3-part training plan.',
      sampleNote: `Current sample: ${completed.length} completed matches, ${allMatchesData.totalPoints} total logged points.`,
      priorities: [fallback],
      drillLibrary: DRILL_LIBRARY,
    };
  }

  const latest = [...completed].sort((a, b) => (b.parsedDateMs ?? 0) - (a.parsedDateMs ?? 0))[0] ?? null;
  const candidates: CoachInsight[] = [
    generateTrajectoryInsight(allMatchesData),
    generateClutchInsight(latest),
    generateShotProfileInsight(latest),
    generateMomentumInsight(latest),
  ];

  const weight: Record<CoachSeverity, number> = { priority: 3, watch: 2, strength: 1 };
  const ranked = [...candidates].sort((a, b) => weight[b.severity] - weight[a.severity]).slice(0, 3);

  return {
    summary: `Synthesized from ${completed.length} completed match${completed.length === 1 ? '' : 'es'} (${allMatchesData.totalPoints} logged points).`,
    sampleNote: allMatchesData.totalPoints < 40 ? 'Low sample (<40 pts): treat priorities as directional.' : null,
    priorities: ranked,
    drillLibrary: DRILL_LIBRARY,
  };
}

export function generateOverallPlayerSummary(
  overviewData: CareerAnalytics,
  trendsData: CareerAnalytics = overviewData
): CoachInsight {
  if (!overviewData.hasData || overviewData.matchesRecorded === 0) {
    return {
      id: 'overall-player-empty',
      chartType: 'overallPlayer',
      headline: 'State of Your Game: No matches recorded yet',
      severity: 'watch',
      evidence: ['0 matches in scope. Log a match in GameTime to establish your player profile.'],
      tacticalCue: 'Visit /learn to preview targeted serve, return, and pressure drills while you build match data.',
      recommendedDrill: drillById('serve-plus-one-targets'),
    };
  }

  if (overviewData.totalPoints < 15) {
    return {
      id: 'overall-player-low-sample',
      chartType: 'overallPlayer',
      headline: 'State of Your Game: Early sample building',
      severity: 'watch',
      evidence: [
        `Matches: ${overviewData.matchesRecorded} · Logged points: ${overviewData.totalPoints} (${fmtPct(overviewData.totalPointsWon)} won)`,
      ],
      tacticalCue: 'Log at least 15+ points to unlock strength/bottleneck diagnosis; open /learn for foundational drills.',
      recommendedDrill: drillById('serve-plus-one-targets'),
    };
  }

  const completed = overviewData.matches.filter((m) => m.outcome.normalizedStatus === 'COMPLETED');
  const latest = [...completed].sort((a, b) => (b.parsedDateMs ?? 0) - (a.parsedDateMs ?? 0))[0] ?? overviewData.matches[0] ?? null;
  const signals: CoachInsight[] = [
    generateTrajectoryInsight(trendsData),
    generateClutchInsight(latest),
    generateShotProfileInsight(latest),
    generateMomentumInsight(latest),
  ];
  const strength = signals.find((s) => s.severity === 'strength') ?? signals[0];
  const bottleneck = signals.find((s) => s.severity === 'priority') ?? signals.find((s) => s.severity === 'watch') ?? signals[0];

  const domText = overviewData.serveReturn.dominanceRatioGated && overviewData.serveReturn.dominanceRatio !== null
    ? overviewData.serveReturn.dominanceRatio.toFixed(2)
    : '—';
  const recordText = `${overviewData.statusBreakdown.decidedWins + overviewData.statusBreakdown.forfeitWins}–${overviewData.statusBreakdown.decidedLosses + overviewData.statusBreakdown.forfeitLosses}`;

  return {
    id: 'overall-player-summary',
    chartType: 'overallPlayer',
    headline: `State of Your Game: ${bottleneck.severity === 'priority' ? 'Clear #1 bottleneck identified' : 'Balanced competitive foundation'}`,
    severity: bottleneck.severity,
    evidence: [
      `Record: ${recordText} · Points won: ${fmtPct(overviewData.totalPointsWon)} · Dominance ratio: ${domText}`,
      `Biggest strength: ${strength.headline}`,
      `#1 bottleneck: ${bottleneck.headline}`,
    ],
    tacticalCue: `${bottleneck.tacticalCue} Open /learn for your ranked 3-drill training plan.`,
    recommendedDrill: bottleneck.recommendedDrill,
  };
}

export function generateOverallMatchSummary(matchDetailData: MatchAnalytics | null): CoachInsight {
  if (!matchDetailData || matchDetailData.totalPoints < 15) {
    return {
      id: 'overall-match-low-sample',
      chartType: 'overallMatch',
      headline: 'Match Takeaway: Sample too small for full diagnosis',
      severity: 'watch',
      evidence: [`Logged points: ${matchDetailData?.totalPoints ?? 0} (requires >= 15 points).`],
      tacticalCue: 'Score more points in GameTime to synthesize momentum, clutch, and shot-profile drivers.',
      recommendedDrill: drillById('serve-plus-one-targets'),
    };
  }

  const won = matchDetailData.outcome.outcome === 'WIN';
  const lost = matchDetailData.outcome.outcome === 'LOSS';
  const c = matchDetailData.classifications;
  const p = matchDetailData.pressure;
  const m = matchDetailData.momentum;
  const dom = matchDetailData.serveReturn.dominanceRatioGated && matchDetailData.serveReturn.dominanceRatio !== null
    ? matchDetailData.serveReturn.dominanceRatio.toFixed(2)
    : '—';

  let driver = 'Balanced point-by-point execution';
  let severity: CoachSeverity = won ? 'strength' : 'watch';
  let drill = drillById('serve-plus-one-targets');
  let cue = 'Maintain high first-serve percentage and deep middle returns in your next match.';

  if (c.netAggressionMargin <= -4 || (c.winnerToUeRatio !== null && c.winnerToUeRatio < 0.7)) {
    driver = lost ? 'unforced error leakage' : 'surviving error leakage with key holds';
    severity = 'priority';
    drill = drillById('three-ball-net-finish');
    cue = 'Cut unforced errors on neutral balls by aiming 2 meters inside the lines.';
  } else if (p.clutchDeltaEligible && (p.clutchDeltaPct ?? 0) <= -8) {
    driver = lost ? 'pressure-point drop-off' : 'winning despite a negative clutch gap';
    severity = 'priority';
    drill = drillById('thirty-all-pressure-games');
    cue = 'Use a simple serve+1 or deep-middle return script on 30-30 and break points.';
  } else if (p.clutchDeltaEligible && (p.clutchDeltaPct ?? 0) >= 5 && won) {
    driver = 'clutch performance under pressure';
    severity = 'strength';
    drill = drillById('thirty-all-pressure-games');
    cue = 'Keep trusting your primary weapon on high-leverage points.';
  } else if ((matchDetailData.serveReturn.servicePoints.pct ?? 0) >= 62 && won) {
    driver = 'serve dominance';
    severity = 'strength';
    drill = drillById('serve-plus-one-targets');
    cue = 'Continue pairing body/T first serves with aggressive +1 forehands.';
  } else if (m.maxPointLossStreak >= 6) {
    driver = 'multi-point momentum droughts';
    severity = 'priority';
    drill = drillById('two-point-reset-routine');
    cue = 'Slow down after 2–3 lost points in a row to reset your rhythm.';
  }

  const headlinePrefix = won ? 'Match won via' : lost ? 'Match lost due to' : 'Match takeaway:';
  const clutchText = p.clutchDeltaEligible && p.clutchDeltaPct !== null
    ? `${p.clutchDeltaPct > 0 ? '+' : ''}${p.clutchDeltaPct.toFixed(1)} pp`
    : 'gated';

  return {
    id: 'overall-match-summary',
    chartType: 'overallMatch',
    headline: `${headlinePrefix} ${driver}`,
    severity,
    evidence: [
      `Points won: ${fmtPct(matchDetailData.totalPointsWon)} · Dominance ratio: ${dom}`,
      `Clutch delta: ${clutchText} · Net aggression margin: ${c.netAggressionMargin > 0 ? `+${c.netAggressionMargin}` : c.netAggressionMargin}`,
      `Point streaks: +${m.maxPointWinStreak} best run / −${m.maxPointLossStreak} longest drought`,
    ],
    tacticalCue: cue,
    recommendedDrill: drill,
  };
}

export interface SingleMatchCoachView {
  overall: CoachInsight;
  priorities: CoachInsight[];
  sampleNote: string | null;
}

export function generateSingleMatchCoachView(matchDetailData: MatchAnalytics | null): SingleMatchCoachView {
  const overall = generateOverallMatchSummary(matchDetailData);
  const weight: Record<CoachSeverity, number> = { priority: 3, watch: 2, strength: 1 };
  const priorities = [
    generateMomentumInsight(matchDetailData),
    generateClutchInsight(matchDetailData),
    generateShotProfileInsight(matchDetailData),
  ].sort((a, b) => weight[b.severity] - weight[a.severity]);

  const sampleNote = !matchDetailData || matchDetailData.totalPoints < 15
    ? `Single-match sample: ${matchDetailData?.totalPoints ?? 0} logged points (log 15+ points for full match coaching).`
    : null;

  return { overall, priorities, sampleNote };
}
