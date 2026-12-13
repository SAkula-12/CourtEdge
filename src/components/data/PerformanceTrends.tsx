import { useMemo, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { formatSurfaceLabel, type CareerAnalytics, type MatchAnalytics, type ProportionStat, type SplitBucket } from '@/lib/analytics';
import { generateTrajectoryInsight } from '@/lib/ai/coachEngine';
import { CoachInsightCard } from './CoachInsightCard';
import { Rate, Section, Table, dateLabel, interval, opponentLabel, percent, score, statusLabel } from './TennisUI';
import styles from './tennis.module.css';

const seriesOptions = [
  ['total', 'Total points'],
  ['service', 'Serve points'],
  ['return', 'Return points'],
] as const;
type Series = typeof seriesOptions[number][0];

function selectRate(match: MatchAnalytics, series: Series): ProportionStat {
  if (series === 'service') return match.serveReturn.servicePoints;
  if (series === 'return') return match.serveReturn.returnPoints;
  return match.totalPointsWon;
}

function Trajectory({ matches }: { matches: MatchAnalytics[] }) {
  const [series, setSeries] = useState<Series>('total');
  const [selected, setSelected] = useState<string>();
  const dated = matches.filter((match) => match.totalPoints > 0 && match.parsedDateMs !== null)
    .sort((first, second) => (first.parsedDateMs ?? 0) - (second.parsedDateMs ?? 0) || first.match.id.localeCompare(second.match.id));
  const shown = dated.filter((match) => selectRate(match, series).pct !== null);
  const points = shown.map((match, index) => {
    const stat = selectRate(match, series);
    const x = shown.length === 1 ? 385 : 80 + index * 610 / (shown.length - 1);
    const windowStart = Math.max(0, index - 2);
    const slice = shown.slice(windowStart, index + 1);
    const rollingPct = slice.reduce((sum, m) => sum + (selectRate(m, series).pct ?? 0), 0) / slice.length;
    return { match, stat, x, rollingPct };
  });
  const y = (value: number) => 204 - value * 1.78;
  const currentIndex = Math.max(0, points.findIndex((entry) => entry.match.match.id === selected));
  const current = points.find((entry) => entry.match.match.id === selected) ?? points.at(-1);
  const activeIdx = current ? points.indexOf(current) : -1;

  const scrubFromPointer = (event: PointerEvent<SVGSVGElement>) => {
    if (points.length === 0) return;
    if (points.length === 1) { setSelected(points[0].match.match.id); return; }
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((event.clientX - rect.left) / rect.width) * 720;
    let best = points[0];
    let bestDist = Math.abs(svgX - best.x);
    for (const pt of points) {
      const dist = Math.abs(svgX - pt.x);
      if (dist < bestDist) { best = pt; bestDist = dist; }
    }
    setSelected(best.match.match.id);
  };

  const handleKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    if (points.length < 2 || activeIdx < 0) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      setSelected(points[Math.min(points.length - 1, activeIdx + 1)].match.match.id);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setSelected(points[Math.max(0, activeIdx - 1)].match.match.id);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setSelected(points[0].match.match.id);
    } else if (event.key === 'End') {
      event.preventDefault();
      setSelected(points[points.length - 1].match.match.id);
    }
  };

  return <Section title="Match trajectory" intro="Each marker is a match with 95% Wilson intervals and a 3-match rolling baseline. Hover, tap, or use Left/Right arrows.">
    <div className={styles.actions} aria-label="Trajectory series" role="group">
      {seriesOptions.map(([key, label]) => <button key={key} type="button" className="ce-secondary ce-action" aria-pressed={key === series} onClick={() => setSeries(key)}>{label}</button>)}
    </div>
    {points.length === 0 ? <p className="ce-muted text-sm">No dated matches have logged points for this series.</p> : <>
      <div className={styles.chartLegend}>
        <span><span className={styles.legendLineSolid} aria-hidden="true" /> Match %</span>
        <span><span className={styles.legendLineDashed} aria-hidden="true" /> 3-match rolling avg</span>
        <span>Whiskers: 95% CI</span>
      </div>
      <figure className={styles.chart}>
        <svg
          viewBox="0 0 720 228"
          tabIndex={0}
          role="img"
          aria-label="Interactive match trajectory percentages with 95 percent intervals and 3-match rolling average. Use Left and Right arrow keys to inspect matches."
          className={styles.interactiveSvg}
          onPointerDown={scrubFromPointer}
          onPointerMove={(event) => { if (event.pointerType === 'mouse' || event.buttons > 0) scrubFromPointer(event); }}
          onKeyDown={handleKeyDown}
        >
          {([0, 25, 50, 75, 100]).map((tick) => <g key={tick}>
            <line x1="80" y1={y(tick)} x2="690" y2={y(tick)} stroke={tick === 50 ? 'var(--ce-control-border)' : 'var(--ce-border)'} strokeDasharray={tick === 50 ? '4 4' : undefined} />
            <text x="72" y={y(tick)} dominantBaseline="middle" textAnchor="end" fill="var(--ce-text-muted)">{tick}%</text>
          </g>)}
          {points.length > 1 && <>
            <polyline points={points.map(({ x, rollingPct }) => `${x},${y(rollingPct)}`).join(' ')} fill="none" stroke="var(--ce-text-muted)" strokeWidth="1.75" strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
            <polyline points={points.map(({ stat, x }) => `${x},${y(stat.pct ?? 0)}`).join(' ')} fill="none" stroke="var(--ce-accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </>}
          {current && (
            <line x1={current.x} x2={current.x} y1={y(100)} y2={y(0)} stroke="var(--ce-text)" strokeDasharray="2 3" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />
          )}
          {points.map(({ match, stat, x }) => {
            const isCurrent = current?.match.match.id === match.match.id;
            return <g key={match.match.id}>
              {stat.ci95 && <line x1={x} x2={x} y1={y(stat.ci95.lowerPct)} y2={y(stat.ci95.upperPct)} stroke="var(--ce-control-border)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
              <circle cx={x} cy={y(stat.pct ?? 0)} r={isCurrent ? 6 : 3.5}
                fill={isCurrent ? 'var(--ce-accent)' : 'var(--ce-text)'}
                stroke={isCurrent ? 'var(--ce-canvas)' : 'none'} strokeWidth={isCurrent ? 2 : 0} />
            </g>;
          })}
        </svg>
        <figcaption>Oldest match on the left · Newest match on the right</figcaption>
      </figure>
      <label className={styles.field}>Inspect a match<select className="ce-field" value={current?.match.match.id ?? ''} onChange={(event) => setSelected(event.target.value)}>
        {points.map(({ match }) => <option key={match.match.id} value={match.match.id}>{dateLabel(match.parsedDateMs)} · vs {opponentLabel(match.normalizedOpponent)}</option>)}
      </select></label>
      {current && (
        <div className={styles.tooltipCard} aria-live="polite">
          <div className={styles.tooltipHead}>
            <strong>vs {opponentLabel(current.match.normalizedOpponent)}</strong>
            <span>{percent(current.stat.pct)} ({current.stat.numerator}/{current.stat.denominator})</span>
          </div>
          <p className="text-sm">
            {score(current.match)} · {statusLabel(current.match)} · {formatSurfaceLabel(current.match.normalizedSurface)} · {dateLabel(current.match.parsedDateMs)}
          </p>
          <p className="ce-muted text-xs">
            95% CI {interval(current.stat)} · 3-match rolling avg: {current.rollingPct.toFixed(1)}%
            {points.length > 1 && ` · Match ${currentIndex + 1} of ${points.length}`}
          </p>
        </div>
      )}
      <details className={styles.disclosure}>
        <summary>View trajectory table</summary>
        <Table label="Match trajectory data" columns={['Date', 'Opponent', 'Result', 'Points won']} rows={points.map(({ match, stat }) => ({
          key: match.match.id, cells: [dateLabel(match.parsedDateMs), opponentLabel(match.normalizedOpponent), statusLabel(match), <Rate key="rate" stat={stat} />],
        }))} />
      </details>
    </>}
  </Section>;
}

function SplitTable({ label, buckets }: { label: string; buckets: SplitBucket[] }) {
  if (!buckets.length) return <p className="ce-muted text-sm">No splits in the current view.</p>;
  return <Table label={label} columns={[label, 'Matches (W–L)', 'Points won', 'Serve', 'Return', 'Unforced errors']} rows={buckets.map((bucket) => ({
    key: bucket.key,
    cells: [<><span>{bucket.label}</span>{!bucket.meetsSampleGate && <span className={`block ${styles.caution}`}>Low sample</span>}</>,
      `${bucket.matchesCount} (${bucket.wins}–${bucket.losses})`, <Rate key="points" stat={bucket.pointsWon} showPercent={bucket.meetsSampleGate} />,
      <Rate key="serve" stat={bucket.servicePointsWon} showPercent={bucket.meetsSampleGate} />, <Rate key="return" stat={bucket.returnPointsWon} showPercent={bucket.meetsSampleGate} />, <Rate key="errors" stat={bucket.playerUeRate} showPercent={bucket.meetsSampleGate} />],
  }))} />;
}

export function PerformanceTrends({ data, changeWindow, showOpponent }: {
  data: CareerAnalytics; changeWindow: (size: number) => void; showOpponent: (key: string) => void;
}) {
  const trend = data.trends;
  const trajectoryInsight = useMemo(() => generateTrajectoryInsight(data), [data]);
  const pointsIn = (ids: string[]) => {
    const scope = new Set(ids);
    return data.matches.reduce((sum, match) => sum + (scope.has(match.match.id) ? match.totalPoints : 0), 0);
  };
  return <>
    <Section title="Recent and prior matches" intro="Compares the latest completed matches with all earlier completed matches in scope. Forfeits contribute only the points actually logged.">
      <div className={styles.actions} role="group" aria-label="Match comparison window">
        {[3, 5].map((size) => <button key={size} type="button" className="ce-secondary ce-action" aria-pressed={trend.windowSize === size} onClick={() => changeWindow(size)}>Last {size} vs earlier</button>)}
      </div>
      {!trend.hasEnoughMatches && <p className={styles.caution}>Not enough matches for a reliable comparison in this view.</p>}
      <p className="ce-muted text-sm">Recent: {trend.recentMatchCount} matches · {pointsIn(trend.recentMatchIds)} logged points. Earlier: {trend.priorMatchCount} matches · {pointsIn(trend.priorMatchIds)} logged points.</p>
      <Table label="Recent and prior comparison" columns={['Metric', `Recent (${trend.recentMatchCount} matches)`, `Prior (${trend.priorMatchCount} matches)`, 'Shift']} rows={trend.metrics.map((metric) => ({
        key: metric.id,
        cells: [metric.label, <Rate key="recent" stat={metric.recent} />, <Rate key="prior" stat={metric.prior} />, metric.meetsGate && metric.direction !== 'FLAT' && metric.zTest.deltaPct !== null
          ? `${metric.zTest.deltaPct > 0 ? '+' : ''}${metric.zTest.deltaPct.toFixed(1)} pp · ${metric.direction === 'UP' ? 'Notable rise' : 'Notable drop'}`
          : metric.zTest.deltaPct === null ? '—' : !metric.meetsGate
            ? 'Needs ≥40 pts & ≥2 matches per window' : 'No statistically reliable shift'],
      }))} />
    </Section>
    <Trajectory matches={data.matches} />
    <CoachInsightCard insight={trajectoryInsight} />
    <Section title="Winner-to-error ratio by match" intro="Includes aces with winners. A ratio requires recorded unforced errors and sufficient point classification coverage.">
      {data.matchSeries.some(({ winnerToUeRatio }) => winnerToUeRatio !== null)
        ? <details className={styles.disclosure}><summary>View ratios and counts</summary>
          <Table label="Winner-to-error ratios" columns={['Match', 'Aces and winners', 'Unforced errors', 'Ratio']}
            rows={data.matchSeries.map((match) => ({
              key: match.matchId, cells: [`${dateLabel(match.parsedDateMs)} · vs ${opponentLabel(match.opponentName)}`, match.winnerAndAceCount ?? '—', match.playerUeCount ?? '—', match.winnerToUeRatio?.toFixed(2) ?? '—'],
            }))} />
        </details>
        : <p className="ce-muted text-sm">No eligible winner-to-error ratios in this view.</p>}
    </Section>
    <Section title="Surface and format splits" intro="Treat a split as a small sample when it has fewer than two matches or 30 logged points.">
      <SplitTable label="Surface" buckets={data.splits.bySurface} />
      <SplitTable label="Format" buckets={data.splits.byFormat} />
    </Section>
    <Section title="Opponent record">
      <Table label="Opponent record" columns={['Opponent', 'Matches (W–L)', 'Sets (W–L)', 'Points won', 'Last played', 'History']} rows={data.splits.byOpponent.map((bucket) => {
        const matches = data.matches.filter((match) => match.opponentKey === bucket.key);
        const date = matches.reduce<number | null>((latest, match) => match.parsedDateMs !== null && (latest === null || match.parsedDateMs > latest) ? match.parsedDateMs : latest, null);
        const [won, lost] = matches.reduce(([won, lost], match) => [won + match.outcome.setsWon, lost + match.outcome.setsLost], [0, 0]);
        return { key: bucket.key, cells: [
          <><span>{opponentLabel(bucket.label)}</span>{!bucket.meetsSampleGate && <span className={`block ${styles.caution}`}>Low sample</span>}</>,
          `${bucket.matchesCount} (${bucket.wins}–${bucket.losses})`, `${won}–${lost}`, <Rate key="points" stat={bucket.pointsWon} />, dateLabel(date),
          <button key="filter" className="ce-secondary ce-action" type="button" onClick={() => showOpponent(bucket.key)} aria-label={`Filter history by ${opponentLabel(bucket.label)}`}>Filter</button>,
        ] };
      })} />
    </Section>
  </>;
}
