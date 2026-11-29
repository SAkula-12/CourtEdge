'use client';

import { useCallback, useMemo } from 'react';
import { CourtLink } from '@/lib/account-cache/CourtLink';
import { ArrowLeft } from 'lucide-react';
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
  return <>
    <Section title="Point outcomes" intro={`${c.classifiedPoints}/${c.totalPoints} points classified · ${c.unclassifiedPoints} unclassified`}>
      <Table label="Point outcomes" columns={['Recorded outcome', data.displayPlayerName, opponentLabel(data.normalizedOpponent)]} rows={rows} />
      {c.hasDoubleFaults && <p className="ce-muted text-sm">Double faults appear separately only when recorded as such in older matches.</p>}
    </Section>
    <Section title="Winner shot types" intro="Shot type is recorded on winners only. Aces and errors are excluded.">
      {shots.taggedWinners === 0 ? <p className="ce-muted text-sm">No tagged winners recorded in this match.</p> : <>
        <p className="ce-muted text-sm">{shots.taggedWinners}/{shots.totalWinners} winners tagged · {shots.untaggedWinners} untagged</p>
        <ul className={styles.bars}>{shots.entries.filter((shot) => shot.shotType !== 'UNTAGGED' && shot.count > 0).map((shot) => <li key={shot.shotType}>
          <span className="text-sm">{shot.label} · {shot.count} ({percent(shot.shareOfTaggedPct)})</span>
          <meter aria-label={`${shot.label} share of tagged winners`} min={0} max={100} value={shot.shareOfTaggedPct ?? 0} />
        </li>)}</ul>
      </>}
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
  return <Section title="Pressure points" intro="The same point can count in more than one situation. Percentages are hidden for small samples.">
    <Table label="Pressure situations" columns={['Situation', 'Result']} rows={rows.map(([label, stat]) => ({ key: label, cells: [label, <Rate key="rate" stat={stat} hideSmall />] }))} />
    <StatStrip items={[
      { label: 'High-leverage points won', value: `${pressure.highLeveragePoints.numerator}/${pressure.highLeveragePoints.denominator}`, detail: <Rate stat={pressure.highLeveragePoints} hideSmall /> },
      { label: 'Neutral points won', value: `${pressure.neutralPoints.numerator}/${pressure.neutralPoints.denominator}`, detail: <Rate stat={pressure.neutralPoints} hideSmall /> },
      { label: 'Pressure difference', value: pressure.clutchDeltaEligible && pressure.clutchDeltaPct !== null ? `${pressure.clutchDeltaPct.toFixed(1)} pp` : '—', detail: 'Requires at least 10 points in each group' },
    ]} />
  </Section>;
}

function Momentum({ data }: { data: MatchAnalytics }) {
  const points = data.timeline.points;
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
  return <Section title="Momentum" intro="Cumulative points won minus points lost, in recorded order.">
    {points.length < 2 ? <p className="ce-muted text-sm">At least two logged points are needed for the momentum chart.</p> : <>
      <figure className={styles.chart}>
        <svg viewBox="0 0 720 225" role="img" aria-label="Cumulative point differential with set, break, and tiebreak markers">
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
        </svg>
        <figcaption>Positive values indicate more points won than lost. Triangles mark breaks of serve; squares mark completed tiebreaks. This chart does not predict an outcome.</figcaption>
      </figure>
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
        <BoxScore data={data} />
        <PointOutcomes data={data} />
        <SetComparison data={data} />
        <Pressure data={data} />
        <Momentum data={data} />
        <PointReview data={data} />
      </>}
  </div>;
}
