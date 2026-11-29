import type { ReactNode } from 'react';
import { CourtLink } from '@/lib/account-cache/CourtLink';
import { ArrowRight, LoaderCircle } from 'lucide-react';
import { type MatchAnalytics, type ProportionStat, formatFormatLabel, formatSurfaceLabel } from '@/lib/analytics';
import { isValidMatchId } from '@/lib/analytics/loader';
import { formatDisplayName } from '@/lib/privacy';
import styles from './tennis.module.css';

export const percent = (value: number | null) => value === null ? '—' : `${value.toFixed(1)}%`;
export const interval = (stat: ProportionStat) => stat.ci95
  ? `${stat.ci95.lowerPct.toFixed(1)}–${stat.ci95.upperPct.toFixed(1)}%`
  : '—';
export const dateLabel = (value: number | null) => value === null ? 'Date unavailable'
  : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(value);
export const score = (match: MatchAnalytics) => match.outcome.scoreSummary || '—';
export const opponentLabel = (name: string) => formatDisplayName({ name, age: undefined, isMinor: true });
export const resumable = (match: MatchAnalytics) => match.outcome.isInProgress || match.outcome.isSuspended;
export function statusLabel(match: MatchAnalytics) {
  if (match.outcome.isForfeit && match.outcome.outcome === 'WIN') return 'Won (opponent forfeit)';
  return match.outcome.statusLabel;
}
export const formatRules = (match: MatchAnalytics) => [
  formatSurfaceLabel(match.normalizedSurface), formatFormatLabel(match.normalizedFormat),
  match.timeline.scoringFormat === 'no-ad' ? 'No-ad' : 'Advantage scoring',
].join(' · ');

export function Loading() {
  return <p role="status" className={styles.loading}><LoaderCircle aria-hidden="true" size={17} /> Loading local match data…</p>;
}

export function LoadError({ retry }: { retry: () => void }) {
  return <div className={styles.empty}><p role="alert">Local match data could not be loaded. Check this browser’s storage settings and try again.</p><button type="button" className="ce-secondary ce-action" onClick={retry}>Try again</button></div>;
}

export function Section({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return <section className={styles.section}><header><h2>{title}</h2>{intro && <p className="ce-muted">{intro}</p>}</header>{children}</section>;
}

export function Table({ label, columns, rows }: { label: string; columns: ReactNode[]; rows: { key: string; cells: ReactNode[] }[] }) {
  return (
    <div className={styles.tableWrap} tabIndex={0} role="region" aria-label={label}>
      <table className={styles.table}>
        <thead><tr>{columns.map((column, index) => <th key={index} scope="col">{column}</th>)}</tr></thead>
        <tbody>{rows.map(({ key, cells }) => <tr key={key}>{cells.map((cell, index) => index === 0
          ? <th key={index} scope="row">{cell}</th>
          : <td key={index}>{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function Rate({ stat, hideSmall = false, showPercent = true }: { stat: ProportionStat; hideSmall?: boolean; showPercent?: boolean }) {
  if (!stat.denominator) return <span className="ce-muted">—</span>;
  return <span className={styles.rate}>
    {showPercent && (!hideSmall || !stat.lowSample) && <strong>{percent(stat.pct)}</strong>}
    <span className="ce-muted">{stat.numerator}/{stat.denominator}{stat.ci95 && (!hideSmall || !stat.lowSample) ? ` · 95% CI ${interval(stat)}` : ''}</span>
    {stat.lowSample && <span className={styles.caution}>Low sample</span>}
  </span>;
}

export function StatStrip({ items }: { items: { label: string; value: ReactNode; detail?: ReactNode }[] }) {
  return <dl className={styles.stats}>{items.map(({ label, value, detail }) => <div key={label}>
    <dt>{label}</dt><dd className={styles.statValue}>{value}</dd>{detail && <dd className={styles.statDetail}>{detail}</dd>}
  </div>)}</dl>;
}

export function Status({ match }: { match: MatchAnalytics }) {
  const tone = match.outcome.outcome === 'WIN' ? 'success' : match.outcome.outcome === 'LOSS' ? 'danger'
    : match.outcome.isInProgress || match.outcome.isSuspended ? 'warning' : 'text-muted';
  return <span style={{ color: `var(--ce-${tone})` }} className="font-semibold">{statusLabel(match)}</span>;
}

export function MatchLink({ match, label = 'Match details' }: { match: MatchAnalytics; label?: string }) {
  return isValidMatchId(match.match.id)
    ? <CourtLink className="ce-secondary ce-action" href={`/data/${encodeURIComponent(match.match.id)}`}>{label}<ArrowRight size={15} aria-hidden="true" /></CourtLink>
    : <span className="ce-muted">Details unavailable</span>;
}

export function MatchRow({ match }: { match: MatchAnalytics }) {
  return (
    <li className={styles.matchRow}>
      <div className={styles.rowIdentity}>
        <p className="ce-muted text-xs">{dateLabel(match.parsedDateMs)} · {formatRules(match)}</p>
        <p className={styles.matchup}>{match.displayPlayerName} <span className="ce-muted">vs</span> {opponentLabel(match.normalizedOpponent)}</p>
        <p className="text-sm"><span className="font-semibold">{score(match)}</span> <span className="ce-muted">·</span> <Status match={match} /></p>
        <p className="ce-muted text-xs">{match.totalPoints} logged points{match.totalPoints > 0 && match.totalPointsWon.lowSample ? ' · Low sample' : ''}{match.classifications.partialLog ? ' · Partial log' : ''}</p>
      </div>
      <div className={styles.actions}>
        <MatchLink match={match} />
        {resumable(match) && <CourtLink href="/gametime" className="ce-secondary ce-action">Open GameTime</CourtLink>}
      </div>
    </li>
  );
}
