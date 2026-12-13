'use client';

import { useCallback, useMemo, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { CourtLink } from '@/lib/account-cache/CourtLink';
import { ArrowDownRight, ArrowLeft, ArrowUpRight, Flame, Minus, ShieldAlert, Trophy } from 'lucide-react';
import { generateClutchInsight, generateMomentumInsight, generateOverallMatchSummary, generateShotProfileInsight } from '@/lib/ai/coachEngine';
import { GuestModeBar } from '@/components/guest/GuestModeBar';
import { CoachInsightCard } from './CoachInsightCard';
import {
  buildProportion, computeMatchAnalytics, computeServeReturnMetrics, computeClassificationCounts,
  type MatchAnalytics, type ProportionStat, type PlayerSide,
} from '@/lib/analytics';
import { isValidMatchId, loadMatchBundleById } from '@/lib/analytics/loader';
import { useProfileStore } from '@/stores/profileStore';
import { LoadError, Loading, Rate, Section, StatStrip, Status, Table, dateLabel, formatRules, percent, resumable, opponentLabel } from './TennisUI';
import { PointReview } from './PointReview';
import { useLocalAnalytics } from './useLocalAnalytics';
import styles from './tennis.module.css';

function reverseRate(stat: ProportionStat) {
  return buildProportion(stat.denominator - stat.numerator, stat.denominator, stat.minSample);
}

function Scoreboard({ data }: { data: MatchAnalytics }) {
  const sets = data.outcome.setScoreLines;
  const name = (side: PlayerSide) => side === 'PLAYER' ? data.displayPlayerName : opponentLabel(data.normalizedOpponent);
  const score = (set: MatchAnalytics['outcome']['setScoreLines'][number], side: PlayerSide) => {
    const counter = side === 'PLAYER' ? 'player' : 'opponent';
    if (set.isMatchTiebreak) return set.tiebreakPoints?.[counter] ?? '—';
    const games = side === 'PLAYER' ? set.playerGames : set.opponentGames;
    return set.tiebreakPoints ? `${games} (${set.tiebreakPoints[counter]})` : games;
  };
  return <Section title="Score">
    {sets.length === 0 ? <p className="ce-muted">No set scores recorded.</p>
      : <Table label="Set scores" columns={['Player', ...sets.map((set) => set.isMatchTiebreak ? 'Match tiebreak' : `Set ${set.setNumber}`), 'Sets won']} rows={(['PLAYER', 'OPPONENT'] as const).map((side) => ({
        key: side,
        cells: [<>{name(side)}{data.outcome.officialWinner === side && <span className="ce-muted"> · Winner</span>}</>,
          ...sets.map((set) => score(set, side)), side === 'PLAYER' ? data.outcome.setsWon : data.outcome.setsLost],
      }))} />}
  </Section>;
}

function BoxScore({ data }: { data: MatchAnalytics }) {
  const stats = data.serveReturn;
  const box = [
    ['Points won', data.totalPointsWon, reverseRate(data.totalPointsWon)],
    ['Serve points won', stats.servicePoints, reverseRate(stats.returnPoints)],
    ['Return points won', stats.returnPoints, reverseRate(stats.servicePoints)],
    ['Service games held', stats.serviceGamesHeld, stats.returnGamesHeldAgainst],
    ['Return games broken', stats.returnGamesBroken, stats.serviceGamesBroken],
    ['Aces per classified service point', stats.playerAceRate, stats.opponentAceRateConceded],
  ] as const;

  return <Section title="Match statistics" intro="Service and return game rates exclude tiebreaks.">
    <Table label="Match statistics" columns={['Metric', data.displayPlayerName, opponentLabel(data.normalizedOpponent)]}
      rows={box.map(([label, player, opponent]) => ({ key: label, cells: [label, <Rate key="player" stat={player} />, <Rate key="opponent" stat={opponent} />] }))} />
    {data.outcome.isForfeit && <p className="ce-muted text-sm">The forfeit decides the match result. Point and game statistics reflect only play recorded before the match ended.</p>}
    <p className="ce-muted text-sm">Points dominance ratio {stats.dominanceRatioGated ? stats.dominanceRatio?.toFixed(2) ?? '—' : '—'}{!stats.dominanceRatioGated && ' · Requires at least 30 logged points and eligible serve and return samples.'}</p>
  </Section>;
}

function PointOutcomes({ data }: { data: MatchAnalytics }) {
  const c = data.classifications;
  const shots = data.playerShotBreakdown;
  const opponentRatio = c.opponentUnforcedErrors > 0 ? (c.opponentWinners + c.opponentAces) / c.opponentUnforcedErrors : null;
  const rows: { key: string; cells: (string | number | React.JSX.Element)[] }[] = [
    { key: 'aces', cells: ['Aces', c.playerAces, c.opponentAces] },
    { key: 'winners', cells: ['Winners', <Rate key="player" stat={c.playerWinnerRate} />, <Rate key="opponent" stat={c.opponentWinnerRate} />] },
    { key: 'forced', cells: ['Forced errors drawn', <Rate key="player" stat={c.forcedErrorsDrawnRate} />, <Rate key="opponent" stat={c.forcedErrorsConcededRate} />] },
    { key: 'errors', cells: ['Unforced errors', <Rate key="player" stat={c.playerUeRate} />, <Rate key="opponent" stat={c.opponentUeRate} />] },
    { key: 'ratio', cells: ['Winner-to-error ratio', c.winnerToUeRatio?.toFixed(2) ?? '—', opponentRatio?.toFixed(2) ?? '—'] },
    { key: 'margin', cells: ['Net aggression margin', c.netAggressionMargin, c.opponentWinners + c.opponentAces + c.forcedErrorsConceded - c.opponentUnforcedErrors] },
  ];
  if (c.hasDoubleFaults) rows.push({ key: 'double-faults', cells: ['Double faults (legacy)', c.playerDoubleFaults, c.opponentDoubleFaults] });

  const rankedShots = shots.entries
    .filter((shot) => shot.shotType !== 'UNTAGGED' && shot.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const topCount = rankedShots[0]?.count ?? 0;

  const earnedPoints = c.playerWinners + c.playerAces + c.forcedErrorsDrawn;
  const errorsGifted = c.playerUnforcedErrors + c.playerDoubleFaults;
  const totalOutcomeVolume = earnedPoints + errorsGifted;
  const earnedPct = totalOutcomeVolume > 0 ? (earnedPoints / totalOutcomeVolume) * 100 : 0;
  const errorsPct = totalOutcomeVolume > 0 ? (errorsGifted / totalOutcomeVolume) * 100 : 0;
  const signedMargin = c.netAggressionMargin > 0 ? `+${c.netAggressionMargin}` : String(c.netAggressionMargin);

  return <>
    <Section title="Point outcomes" intro={`${c.classifiedPoints}/${c.totalPoints} points classified · ${c.unclassifiedPoints} unclassified`}>
      <Table label="Point outcomes" columns={['Recorded outcome', data.displayPlayerName, opponentLabel(data.normalizedOpponent)]} rows={rows} />
      {c.hasDoubleFaults && <p className="ce-muted text-sm">Double faults appear separately only when recorded as such in older matches.</p>}
    </Section>
    <Section title="Aggression vs. leakage" intro="Winner shot types (excluding aces/errors) and earned points vs. errors gifted.">
      <div className={styles.dualGrid}>
        <div className={styles.panel}>
          <div className={styles.panelHead}>
            <h3>Winner shot types</h3>
            <span className="ce-muted text-xs">{shots.taggedWinners}/{shots.totalWinners} tagged</span>
          </div>
          {rankedShots.length === 0 ? <p className="ce-muted text-sm">No tagged winners recorded in this match.</p> : (
            <ul className={styles.shotList}>
              {rankedShots.map((shot, index) => {
                const isDominant = index === 0 && shot.count === topCount;
                const widthPct = Math.max(4, Math.min(100, shot.shareOfTaggedPct ?? 0));
                return (
                  <li key={shot.shotType} className={styles.shotItem}>
                    <div className={styles.shotMeta}>
                      <span className={styles.shotLabel}>
                        {shot.label}
                        {isDominant && <span className={styles.badge}><Trophy size={12} aria-hidden="true" /> Dominant weapon</span>}
                      </span>
                      <span className="text-sm">{shot.count} · {percent(shot.shareOfTaggedPct)}</span>
                    </div>
                    <div className={styles.barTrack} aria-hidden="true">
                      <div className={styles.barFillAccent} style={{ width: `${widthPct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className={styles.panel}>
          <div className={styles.panelHead}>
            <h3>Point-ending distribution</h3>
            <span className={styles.badge}>
              {c.netAggressionMargin > 0 ? <ArrowUpRight size={12} aria-hidden="true" /> : c.netAggressionMargin < 0 ? <ArrowDownRight size={12} aria-hidden="true" /> : <Minus size={12} aria-hidden="true" />}
              Net margin {signedMargin}
            </span>
          </div>
          {totalOutcomeVolume === 0 ? <p className="ce-muted text-sm">No classified earned points or errors recorded yet.</p> : (
            <div className={styles.stackBlock}>
              <div className={styles.stackBar} role="img" aria-label={`Earned points ${earnedPoints} (${earnedPct.toFixed(0)}%) versus errors gifted ${errorsGifted} (${errorsPct.toFixed(0)}%)`}>
                {earnedPoints > 0 && <div className={styles.stackEarned} style={{ width: `${earnedPct}%` }} />}
                {errorsGifted > 0 && <div className={styles.stackErrors} style={{ width: `${errorsPct}%` }} />}
              </div>
              <div className={styles.stackLegend}>
                <div>
                  <span className={styles.legendDotEarned} aria-hidden="true" />
                  <span>Earned (Winners + Aces + Forced)</span>
                  <strong>{earnedPoints} ({earnedPct.toFixed(0)}%)</strong>
                </div>
                <div>
                  <span className={styles.legendDotError} aria-hidden="true" />
                  <span>Errors gifted (UE + DF)</span>
                  <strong>{errorsGifted} ({errorsPct.toFixed(0)}%)</strong>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      <CoachInsightCard insight={generateShotProfileInsight(data)} />
    </Section>
  </>;
}

function SetComparison({ data }: { data: MatchAnalytics }) {
  const perSet = data.outcome.setScoreLines.map((set) => {
    const points = data.timeline.points.filter((point) => point.setId === set.setId);
    const games = data.timeline.games.filter((game) => game.game.setId === set.setId);
    const serve = computeServeReturnMetrics(points, games);
    const classified = computeClassificationCounts(points);
    return { key: set.setId, cells: [
      set.isMatchTiebreak ? 'Match tiebreak' : `Set ${set.setNumber}`, set.displayScore,
      <Rate key="points" stat={buildProportion(points.filter((point) => point.winner === 'PLAYER').length, points.length)} />,
      <Rate key="serve" stat={serve.servicePoints} />, <Rate key="return" stat={serve.returnPoints} />,
      `${serve.serviceGamesHeld.numerator}/${serve.serviceGamesHeld.denominator} · ${serve.returnGamesBroken.numerator}/${serve.returnGamesBroken.denominator}`,
      `${classified.playerWinners} / ${classified.playerUnforcedErrors}`,
    ] };
  });
  return <Section title="Set-by-set performance">
    {perSet.length ? <Table label="Set-by-set performance" columns={['Set', 'Score', 'Points won', 'Serve', 'Return', 'Holds · breaks', 'Winners / errors']} rows={perSet} />
      : <p className="ce-muted text-sm">No sets recorded.</p>}
  </Section>;
}

function Pressure({ data }: { data: MatchAnalytics }) {
  const pressure = data.pressure;
  const rows: [string, ProportionStat][] = [
    ['Break points converted', pressure.breakPointsCreated], ['Break points saved', pressure.breakPointsFaced],
    ['Set points converted', pressure.setPointsFor], ['Set points saved', pressure.setPointsAgainst],
    ['Match points converted', pressure.matchPointsFor], ['Match points saved', pressure.matchPointsAgainst],
    ['Tiebreak points won', pressure.tiebreakPoints], ['Tiebreaks won', pressure.tiebreaksWon],
  ];
  if (data.timeline.scoringFormat === 'no-ad' || pressure.noAdDecidingPoints.denominator > 0) rows.push(['No-ad deciding points won', pressure.noAdDecidingPoints]);

  const highPct = pressure.highLeveragePoints.pct;
  const neutralPct = pressure.neutralPoints.pct;
  const delta = pressure.clutchDeltaEligible && pressure.clutchDeltaPct !== null ? pressure.clutchDeltaPct : null;
  const deltaLabel = delta !== null ? `${delta > 0 ? '+' : ''}${delta.toFixed(1)} pp` : '—';
  const clampedDelta = delta !== null ? Math.max(-50, Math.min(50, delta)) : 0;

  return <Section title="Pressure points" intro="The same point can count in more than one situation. Percentages are hidden for small samples.">
    <Table label="Pressure situations" columns={['Situation', 'Result']} rows={rows.map(([label, stat]) => ({ key: label, cells: [label, <Rate key="rate" stat={stat} hideSmall />] }))} />
    <div className={styles.panel}>
      <div className={styles.panelHead}>
        <h3>Clutch delta gauge</h3>
        <span className={styles.badge}>
          {delta === null ? <Minus size={12} aria-hidden="true" /> : delta >= 0 ? <ArrowUpRight size={12} aria-hidden="true" /> : <ArrowDownRight size={12} aria-hidden="true" />}
          {delta === null ? 'Needs ≥10 pts each' : delta > 0 ? `Clutch +${delta.toFixed(1)} pp` : delta < 0 ? `Pressure ${delta.toFixed(1)} pp` : 'Even 0.0 pp'}
        </span>
      </div>
      <div className={styles.gaugeRows}>
        <div className={styles.gaugeRow}>
          <div className={styles.shotMeta}>
            <span>High-leverage win %</span>
            <strong>{percent(highPct)} ({pressure.highLeveragePoints.numerator}/{pressure.highLeveragePoints.denominator})</strong>
          </div>
          <div className={styles.barTrack} aria-hidden="true">
            <div className={styles.barFillAccent} style={{ width: `${highPct ?? 0}%` }} />
          </div>
        </div>
        <div className={styles.gaugeRow}>
          <div className={styles.shotMeta}>
            <span>Neutral win %</span>
            <strong>{percent(neutralPct)} ({pressure.neutralPoints.numerator}/{pressure.neutralPoints.denominator})</strong>
          </div>
          <div className={styles.barTrack} aria-hidden="true">
            <div className={styles.barFillMuted} style={{ width: `${neutralPct ?? 0}%` }} />
          </div>
        </div>
        <div className={styles.divergingWrap}>
          <div className={styles.shotMeta}>
            <span>Diverging clutch delta ({deltaLabel})</span>
            <span className="ce-muted text-xs">−50 pp · 0 · +50 pp</span>
          </div>
          <div className={styles.divergingTrack} role="img" aria-label={`Clutch delta ${delta === null ? 'insufficient sample' : deltaLabel}`}>
            <div className={styles.divergingCenter} aria-hidden="true" />
            {delta !== null && clampedDelta !== 0 && (
              <div
                className={clampedDelta > 0 ? styles.divergingPos : styles.divergingNeg}
                style={clampedDelta > 0 ? { left: '50%', width: `${clampedDelta}%` } : { left: `${50 + clampedDelta}%`, width: `${Math.abs(clampedDelta)}%` }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
    <StatStrip items={[
      { label: 'High-leverage points won', value: `${pressure.highLeveragePoints.numerator}/${pressure.highLeveragePoints.denominator}`, detail: <Rate stat={pressure.highLeveragePoints} hideSmall /> },
      { label: 'Neutral points won', value: `${pressure.neutralPoints.numerator}/${pressure.neutralPoints.denominator}`, detail: <Rate stat={pressure.neutralPoints} hideSmall /> },
      { label: 'Pressure difference', value: deltaLabel, detail: 'Requires at least 10 points in each group' },
    ]} />
    <CoachInsightCard insight={generateClutchInsight(data)} />
  </Section>;
}

function formatClassificationLabel(value: string) {
  return value.toLowerCase().replaceAll('_', ' ').replace(/^\w/, (ch) => ch.toUpperCase());
}

function Momentum({ data }: { data: MatchAnalytics }) {
  const points = data.timeline.points;
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const activeIndex = points.length === 0 ? -1 : Math.min(Math.max(selectedIndex ?? points.length - 1, 0), points.length - 1);
  const activePoint = activeIndex >= 0 ? points[activeIndex] : null;

  const max = points.reduce((value, point) => Math.max(value, Math.abs(point.cumulativePointDiff)), 1);
  const x = (index: number) => 80 + index * 610 / Math.max(points.length, 1);
  const y = (value: number) => 108 - 85 * value / max;
  const stats = data.momentum;
  const gameById = new Map(data.timeline.games.map((game) => [game.game.id, game]));
  const breaks = points.filter((point) => {
    if (!point.gameEndedAfterPoint || point.isTiebreak || point.isMatchTiebreak) return false;
    const game = gameById.get(point.gameId);
    return game !== undefined && point.gameWinner !== game.startingServer;
  });
  const tiebreaks = points.filter((point) => point.gameEndedAfterPoint && point.isTiebreak);

  const scrubFromPointer = (event: PointerEvent<SVGSVGElement>) => {
    if (points.length < 2) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((event.clientX - rect.left) / rect.width) * 720;
    const ratio = Math.min(1, Math.max(0, (svgX - 80) / 610));
    const idx = Math.min(points.length - 1, Math.max(0, Math.round(ratio * points.length) - 1));
    setSelectedIndex(idx);
  };

  const handleKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    if (points.length < 2) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      setSelectedIndex(Math.min(points.length - 1, activeIndex + 1));
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setSelectedIndex(Math.max(0, activeIndex - 1));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setSelectedIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setSelectedIndex(points.length - 1);
    }
  };

  const rows = data.timeline.setBoundaries.map((set) => {
    const start = points[set.startPointIndex - 1]?.cumulativePointDiff ?? 0;
    const setPoints = points.slice(set.startPointIndex, set.endPointIndex + 1);
    const values = setPoints.map((point) => point.cumulativePointDiff);
    const signed = (value: number) => value > 0 ? `+${value}` : String(value);
    return { key: String(set.setNumber), cells: [
      `Set ${set.setNumber}`, signed(start), signed(values.at(-1) ?? start),
      signed(values.reduce((peak, value) => Math.max(peak, value), start)),
      signed(values.reduce((low, value) => Math.min(low, value), start)), set.pointCount,
    ] };
  });

  const activeServerName = activePoint
    ? (activePoint.server === 'PLAYER' ? data.displayPlayerName : opponentLabel(data.normalizedOpponent))
    : '';
  const activeWinnerName = activePoint
    ? (activePoint.winner === 'PLAYER' ? data.displayPlayerName : opponentLabel(data.normalizedOpponent))
    : '';
  const isCriticalActive = Boolean(activePoint && (activePoint.pressure.isHighLeverage || activePoint.flags.includes('CRITICAL')));

  return <Section title="Momentum" intro="Cumulative points won minus points lost, in recorded order. Hover, tap, or use Left/Right arrows to scrub.">
    {points.length < 2 ? <p className="ce-muted text-sm">At least two logged points are needed for the momentum chart.</p> : <>
      <div className={styles.runBadges}>
        <span className={styles.badge}><Flame size={12} aria-hidden="true" /> Best positive run: +{stats.maxPointWinStreak} pts</span>
        <span className={styles.badge}><ShieldAlert size={12} aria-hidden="true" /> Largest negative run: −{stats.maxPointLossStreak} pts</span>
      </div>
      <figure className={styles.chart}>
        <svg
          viewBox="0 0 720 225"
          tabIndex={0}
          role="img"
          aria-label="Interactive cumulative point differential chart. Use Left and Right arrow keys to inspect individual points."
          className={styles.interactiveSvg}
          onPointerDown={scrubFromPointer}
          onPointerMove={(event) => { if (event.pointerType === 'mouse' || event.buttons > 0) scrubFromPointer(event); }}
          onKeyDown={handleKeyDown}
        >
          {[max, 0, -max].map((tick) => <g key={tick}>
            <line x1={80} x2={690} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? 'var(--ce-control-border)' : 'var(--ce-border)'} strokeDasharray={tick === 0 ? '4 4' : undefined} />
            <text x={72} y={y(tick)} dominantBaseline="middle" textAnchor="end" fill="var(--ce-text-muted)">{tick > 0 ? `+${tick}` : tick}</text>
          </g>)}
          {data.timeline.setBoundaries.filter((set) => set.pointCount > 0).map((set) => <g key={set.setNumber}>
            <line x1={x(set.startPointIndex)} x2={x(set.startPointIndex)} y1={20} y2={196} stroke="var(--ce-control-border)" strokeDasharray="3 5" />
            <text x={Math.min(x(set.startPointIndex) + 4, 635)} y={216} fill="var(--ce-text-muted)">Set {set.setNumber}</text>
          </g>)}
          {breaks.map((point) => <g key={`break-${point.id}`}>
            <title>Break of serve</title>
            <path d={`M ${x(point.pointIndex + 1) - 4} 24 L ${x(point.pointIndex + 1) + 4} 24 L ${x(point.pointIndex + 1)} 31 Z`} fill="var(--ce-accent)" />
          </g>)}
          {tiebreaks.map((point) => <g key={`tiebreak-${point.id}`}>
            <title>{point.isMatchTiebreak ? 'Match tiebreak completed' : 'Set tiebreak completed'}</title>
            <rect x={x(point.pointIndex + 1) - 3} y="34" width="6" height="6" fill="var(--ce-text-muted)" />
          </g>)}
          <polyline points={[`${x(0)},${y(0)}`, ...points.map((point) => `${x(point.pointIndex + 1)},${y(point.cumulativePointDiff)}`)].join(' ')}
            fill="none" stroke="var(--ce-accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          {activePoint && <g>
            <line x1={x(activePoint.pointIndex + 1)} x2={x(activePoint.pointIndex + 1)} y1={20} y2={196} stroke="var(--ce-text)" strokeDasharray="2 3" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            <circle cx={x(activePoint.pointIndex + 1)} cy={y(activePoint.cumulativePointDiff)} r="5" fill="var(--ce-accent)" stroke="var(--ce-canvas)" strokeWidth="2" />
          </g>}
        </svg>
        <figcaption>Positive values indicate more points won than lost. Triangles mark breaks of serve; squares mark completed tiebreaks. This chart does not predict an outcome.</figcaption>
      </figure>
      {activePoint && (
        <div className={styles.tooltipCard} aria-live="polite">
          <div className={styles.tooltipHead}>
            <strong>Point {activePoint.pointIndex + 1} of {points.length}</strong>
            <span>Diff {activePoint.cumulativePointDiff > 0 ? `+${activePoint.cumulativePointDiff}` : activePoint.cumulativePointDiff}</span>
            {isCriticalActive && <span className={styles.badge}>{activePoint.pressure.primaryTag ? formatClassificationLabel(activePoint.pressure.primaryTag) : 'Critical point'}</span>}
          </div>
          <p className="text-sm">
            Set {activePoint.setNumber}, Game {activePoint.gameNumber} ({activePoint.prePointScore.playerGames}–{activePoint.prePointScore.opponentGames}, {activePoint.prePointScore.displayScore}) · Server: {activeServerName}
          </p>
          <p className="ce-muted text-xs">
            Won by {activeWinnerName} · {formatClassificationLabel(activePoint.normalizedClassification)}
            {activePoint.normalizedShotType && activePoint.normalizedShotType !== 'UNTAGGED' ? ` · ${formatClassificationLabel(activePoint.normalizedShotType)}` : ''}
          </p>
        </div>
      )}
      <Table label="Momentum by set" columns={['Set', 'Start', 'End', 'High', 'Low', 'Points']} rows={rows} />
    </>}
    <StatStrip items={[
      { label: 'Longest point runs (won–lost)', value: `${stats.maxPointWinStreak}–${stats.maxPointLossStreak}` },
      { label: 'Longest game runs (won–lost)', value: `${stats.maxGameWinStreak}–${stats.maxGameLossStreak}` },
    ]} />
    <Table label="Situational momentum" columns={['Situation', 'Result']} rows={([
      ['Lead conversion', stats.leadConversion], ['Comeback hold', stats.comebackHold], ['Hold after a break', stats.postBreakConsolidation],
      ['Immediate break-back', stats.immediateBreakBack], ['Bounce-back after player unforced error', stats.bounceBackAfterPlayerUe],
    ] as const).map(([label, stat]) => ({ key: label, cells: [label, <Rate key="rate" stat={stat} hideSmall />] }))} />
    <CoachInsightCard insight={generateMomentumInsight(data)} />
  </Section>;
}

export function MatchDetail({ matchId }: { matchId: string }) {
  const load = useCallback(() => loadMatchBundleById(matchId), [matchId]);
  const source = useLocalAnalytics(load);
  const profile = useProfileStore((state) => state.profile);
  const bundle = source.state === 'ready' ? source.data : null;
  const data = useMemo(() => bundle ? computeMatchAnalytics(bundle, { playerProfile: profile }) : null, [bundle, profile]);
  const unavailable = !isValidMatchId(matchId) || (source.state === 'ready' && data === null);

  return <div className={`ce-page ${styles.workspace}`}>
    <GuestModeBar />
    <div className={styles.actions}><CourtLink href="/data?tab=history" className="ce-secondary ce-action"><ArrowLeft size={16} aria-hidden="true" /> My Tennis</CourtLink></div>
    <header className={`${styles.header} mt-6`}>
      <h1 className="ce-title break-words">{data ? `${data.displayPlayerName} vs ${opponentLabel(data.normalizedOpponent)}` : unavailable ? 'Match not found on this device' : 'Match breakdown'}</h1>
      {data && <>
        <p className="ce-muted">{dateLabel(data.parsedDateMs)} · {formatRules(data)}</p>
        <p className="ce-muted">First server: {data.match.firstServer === 'PLAYER' ? data.displayPlayerName : data.match.firstServer === 'OPPONENT' ? opponentLabel(data.normalizedOpponent) : 'Unknown'} · {data.timeline.targetGames} games per set target · Deciding set: {data.timeline.thirdSetFormat === '10-point-match-tiebreak' ? '10-point match tiebreak' : 'Full set'}</p>
        <div className={styles.actions}><Status match={data} />{resumable(data) && <CourtLink href="/gametime" className="ce-primary ce-action">Open GameTime</CourtLink>}</div>
      </>}
    </header>
    {unavailable ? <div className={styles.empty}><p className="ce-muted">This match is unavailable in this browser’s local records.</p><CourtLink className="ce-primary ce-action" href="/gametime">Open GameTime</CourtLink></div>
      : source.state === 'loading' ? <Loading />
      : source.state === 'error' ? <LoadError retry={source.retry} />
      : data && <>
        {(data.classifications.coverageWarning || data.integrity.orphanedRecords > 0 || data.integrity.anomalies > 0 || data.integrity.warnings.length > 0 || data.outcome.outcomeSource === 'INFERRED_SETS') && <div className={styles.notice}>
          {data.classifications.coverageWarning && <p className={styles.caution}>{data.classifications.partialLog ? 'Partial log · ' : ''}{data.classifications.classifiedPoints}/{data.totalPoints} points classified.</p>}
          {data.integrity.orphanedRecords > 0 && <p className={styles.caution}>Some records with missing links were skipped.</p>}
          {(data.integrity.anomalies > 0 || data.integrity.warnings.length > 0) && <p className={styles.caution}>Some records were incomplete or inconsistent.</p>}
          {data.outcome.outcomeSource === 'INFERRED_SETS' && <p className={styles.caution}>Result inferred from the recorded sets.</p>}
        </div>}
        <Scoreboard data={data} />
        <CoachInsightCard insight={generateOverallMatchSummary(data)} />
        <BoxScore data={data} />
        <PointOutcomes data={data} />
        <SetComparison data={data} />
        <Pressure data={data} />
        <Momentum data={data} />
        <PointReview data={data} />
      </>}
  </div>;
}
