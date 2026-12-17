'use client';

import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { KeyboardEvent } from 'react';
import { CourtLink } from '@/lib/account-cache/CourtLink';
import {
  computeCareerAnalytics, extractPlayerCohorts, formatFormatLabel, formatSurfaceLabel, normalizePlayerCohortKey, parseValidTimestampMs,
  type AnalyticsFilter, type CareerAnalytics, type DatePreset, type SortOrder,
} from '@/lib/analytics';
import { loadAllMatchBundles } from '@/lib/analytics/loader';
import { useProfileStore } from '@/stores/profileStore';
import { LoadError, Loading, MatchLink, MatchRow, Rate, Section, StatStrip, Status, dateLabel, formatRules, opponentLabel, percent, resumable, score } from './TennisUI';
import { generateOverallPlayerSummary } from '@/lib/ai/coachEngine';
import { GuestModeBar } from '@/components/guest/GuestModeBar';
import { UploadBackupButton } from '@/components/guest/UploadBackupButton';
import { CoachInsightCard } from './CoachInsightCard';
import { PerformanceTrends } from './PerformanceTrends';
import { useLocalAnalytics } from './useLocalAnalytics';
import styles from './tennis.module.css';

const views = [
  { id: 'overview', label: 'Overview' },
  { id: 'history', label: 'History' },
  { id: 'trends', label: 'Trends' },
] as const;

type View = typeof views[number]['id'];
type HistorySort = SortOrder | 'wins' | 'losses';

const scopes = [
  ['COMPLETED_AND_ACTIVE', 'Completed + active'],
  ['COMPLETED_ONLY', 'Completed only'],
  ['ALL', 'All recorded'],
] as const;

const dateRanges = [
  ['ALL_TIME', 'All time'], ['7D', 'Last 7 days'], ['30D', 'Last 30 days'],
  ['90D', 'Last 90 days'], ['SEASON', 'This year'], ['CUSTOM', 'Custom'],
] as const;

function getView(): View {
  const candidate = new URLSearchParams(window.location.search).get('tab');
  return views.find(({ id }) => id === candidate)?.id ?? 'overview';
}

function subscribeView(callback: () => void) {
  window.addEventListener('popstate', callback);
  window.addEventListener('courtedge-tennis-view', callback);
  return () => {
    window.removeEventListener('popstate', callback);
    window.removeEventListener('courtedge-tennis-view', callback);
  };
}

function Overview({ data }: { data: CareerAnalytics }) {
  const latest = data.matches.reduce<CareerAnalytics['matches'][number] | null>((best, match) => {
    if (match.outcome.normalizedStatus !== 'COMPLETED' || match.outcome.isAbandoned) return best;
    return !best || (match.parsedDateMs ?? -Infinity) > (best.parsedDateMs ?? -Infinity) ? match : best;
  }, null);
  const record = data.statusBreakdown;
  const statuses = [
    [record.inProgressCount, 'in progress'], [record.suspendedCount, 'suspended'],
    [record.abandonedCount, 'abandoned'], [record.undecidedCompletedCount, 'result unclear'],
  ] as const;

  return <>
    <CoachInsightCard insight={generateOverallPlayerSummary(data, data)} actionHref="/learn" actionLabel="Open Coach & Learn" />
    <Section title="Match record" intro="Match wins and losses count decided completed matches only.">
      <StatStrip items={[
        { label: 'Matches won–lost', value: `${record.decidedWins + record.forfeitWins}–${record.decidedLosses + record.forfeitLosses}`, detail: <><Rate stat={data.matchWinPct} />{(record.forfeitWins > 0 || record.forfeitLosses > 0) && <span>{record.forfeitWins} forfeit wins · {record.forfeitLosses} forfeit losses</span>}</> },
        { label: 'Sets won–lost', value: `${data.setsWon}–${data.setsLost}`, detail: <Rate stat={data.setWinPct} /> },
        { label: 'Games won–lost', value: `${data.gamesWon}–${data.gamesLost}`, detail: <Rate stat={data.gameWinPct} /> },
        { label: 'Results in scope', value: `${data.matchesDecided} decided`, detail: statuses.filter(([count]) => count > 0).map(([count, label]) => `${count} ${label}`).join(' · ') || `${data.matchesRecorded} recorded` },
      ]} />
      {data.matchesDecided === 0 && <p className="ce-muted text-sm">Finish a match in GameTime to build your win–loss record.</p>}
    </Section>
    {latest && <Section title="Latest completed match"><ul className={styles.matchList}><MatchRow match={latest} /></ul></Section>}
    <Section title="Point performance" intro={`${data.totalPoints} logged points across ${data.matchesRecorded} matches in scope. Includes recorded points from unfinished matches when selected.`}>
      <StatStrip items={[
        { label: 'Points won', value: percent(data.totalPointsWon.pct), detail: <Rate stat={data.totalPointsWon} showPercent={false} /> },
        { label: 'Serve points won', value: percent(data.serveReturn.servicePoints.pct), detail: <Rate stat={data.serveReturn.servicePoints} showPercent={false} /> },
        { label: 'Return points won', value: percent(data.serveReturn.returnPoints.pct), detail: <Rate stat={data.serveReturn.returnPoints} showPercent={false} /> },
        { label: 'Points dominance ratio', value: data.serveReturn.dominanceRatioGated ? data.serveReturn.dominanceRatio?.toFixed(2) ?? '—' : '—', detail: !data.serveReturn.dominanceRatioGated ? 'Needs at least 30 points and eligible serve and return samples' : 'Return points won rate ÷ serve points lost rate' },
      ]} />
      <dl className={styles.meta}>
        <div><dt>Service games held</dt><dd><Rate stat={data.serveReturn.serviceGamesHeld} /></dd></div>
        <div><dt>Return games broken</dt><dd><Rate stat={data.serveReturn.returnGamesBroken} /></dd></div>
        <div><dt>Break points converted</dt><dd><Rate stat={data.pressure.breakPointsCreated} hideSmall /></dd></div>
        <div><dt>Break points saved</dt><dd><Rate stat={data.pressure.breakPointsFaced} hideSmall /></dd></div>
      </dl>
    </Section>
    <Section title="Point outcomes" intro={`${data.classifications.classifiedPoints}/${data.classifications.totalPoints} points classified. Classification rates exclude unclassified points.`}>
      {data.excludedPartialLogMatchIds.length > 0 && <p className={styles.caution}>{data.excludedPartialLogMatchIds.length} low-coverage matches were excluded from career winner and unforced error rates.</p>}
      <StatStrip items={[
        { label: 'Aces', value: data.classifications.playerAces, detail: <Rate stat={data.serveReturn.playerAceRate} /> },
        { label: 'Winners', value: data.classifications.playerWinners, detail: <Rate stat={data.classifications.playerWinnerRate} /> },
        { label: 'Forced errors drawn', value: data.classifications.forcedErrorsDrawn, detail: <Rate stat={data.classifications.forcedErrorsDrawnRate} /> },
        { label: 'Unforced errors', value: data.classifications.playerUnforcedErrors, detail: <Rate stat={data.classifications.playerUeRate} /> },
      ]} />
      <p className="ce-muted text-sm">Winner-to-error ratio {data.classifications.winnerToUeRatio?.toFixed(2) ?? '—'} · Net aggression margin {data.classifications.netAggressionMargin}</p>
    </Section>
  </>;
}

function ScopeFilters({ data, filter, cohort, view, update, clear }: {
  data: CareerAnalytics; filter: AnalyticsFilter; cohort: string; view: View;
  update: <Key extends keyof AnalyticsFilter>(key: Key, value: AnalyticsFilter[Key]) => void;
  clear: () => void;
}) {
  const active = [filter.surface, filter.format, filter.opponent, filter.datePreset && filter.datePreset !== 'ALL_TIME'].filter(Boolean).length;
  const opponent = data.availableOpponents.findIndex(({ key }) => key === filter.opponent);
  const player = data.cohorts.findIndex(({ key }) => key === cohort);
  return <div className={styles.filter} aria-label="Match filters" role="group">
    {data.cohorts.length > 1 && <label className={styles.field}>Player
      <select className="ce-field" value={player < 0 ? '' : String(player)} onChange={(event) => update('playerCohort', event.target.value === '' ? 'ALL' : data.cohorts[Number(event.target.value)]?.key)}>
        <option value="">All recorded players</option>
        {data.cohorts.map(({ key, displayName, matchCount }, index) => <option key={key} value={index}>{displayName} · {matchCount} {matchCount === 1 ? 'match' : 'matches'}</option>)}
      </select>
    </label>}
    <div className={styles.actions} role="group" aria-label="Match status scope">
      {view === 'trends' ? <p className="ce-muted text-sm">Trends use completed matches.</p> : scopes.map(([value, label]) => <button type="button" key={value} className="ce-secondary ce-action" aria-pressed={(filter.statusFilter ?? 'COMPLETED_AND_ACTIVE') === value} onClick={() => update('statusFilter', value)}>{label}</button>)}
      {(active > 0 || (view !== 'trends' && filter.statusFilter && filter.statusFilter !== 'COMPLETED_AND_ACTIVE')) &&
        <button type="button" className="ce-secondary ce-action" onClick={clear}>Clear filters</button>}
    </div>
    <details>
      <summary>Filters{active ? ` (${active})` : ''}</summary>
      <div className={styles.fields}>
        <label>Date range<select className="ce-field" value={filter.datePreset ?? 'ALL_TIME'} onChange={(event) => update('datePreset', event.target.value as DatePreset)}>
          {dateRanges.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Surface<select className="ce-field" value={filter.surface ?? ''} onChange={(event) => update('surface', event.target.value)}>
          <option value="">All surfaces</option>{data.availableSurfaces.map((surface) => <option key={surface} value={surface}>{formatSurfaceLabel(surface)}</option>)}
        </select></label>
        <label>Format<select className="ce-field" value={filter.format ?? ''} onChange={(event) => update('format', event.target.value)}>
          <option value="">All formats</option>{data.availableFormats.map((format) => <option key={format} value={format}>{formatFormatLabel(format)}</option>)}
        </select></label>
        <label>Opponent<select className="ce-field" value={opponent < 0 ? '' : String(opponent)} onChange={(event) => update('opponent', event.target.value === '' ? '' : data.availableOpponents[Number(event.target.value)]?.key)}>
          <option value="">All opponents</option>{data.availableOpponents.map(({ key, label }, index) => <option key={key} value={index}>{opponentLabel(label)}</option>)}
        </select></label>
        {filter.datePreset === 'CUSTOM' && <>
          <label>From (UTC)<input type="date" className="ce-field" value={filter.customStartDate ?? ''} onChange={(event) => update('customStartDate', event.target.value)} /></label>
          <label>Through (UTC)<input type="date" className="ce-field" value={filter.customEndDate ?? ''} onChange={(event) => update('customEndDate', event.target.value)} /></label>
        </>}
      </div>
    </details>
  </div>;
}

export function TennisWorkspace() {
  const source = useLocalAnalytics(loadAllMatchBundles);
  const profile = useProfileStore((state) => state.profile);
  const view = useSyncExternalStore<View>(subscribeView, getView, () => 'overview');
  const [filter, setFilter] = useState<AnalyticsFilter>({});
  const [showLimit, setShowLimit] = useState(25);
  const [historySort, setHistorySort] = useState<HistorySort>('newest');
  const [opponentSearch, setOpponentSearch] = useState('');
  const tabRefs = useRef<Partial<Record<View, HTMLButtonElement>>>({});
  const bundles = source.state === 'ready' ? source.data : null;
  const badRange = filter.datePreset === 'CUSTOM' && !!filter.customStartDate && !!filter.customEndDate && filter.customStartDate > filter.customEndDate;
  const cohort = useMemo(() => {
    if (!bundles?.length) return 'ALL';
    const cohorts = extractPlayerCohorts(bundles, profile);
    if (filter.playerCohort === 'ALL' || cohorts.some(({ key }) => key === filter.playerCohort)) return filter.playerCohort ?? 'ALL';
    if (profile && cohorts.some(({ key }) => key === normalizePlayerCohortKey(profile.name))) return normalizePlayerCohortKey(profile.name);
    const latest = bundles.reduce((best, bundle) =>
      (parseValidTimestampMs(bundle.match.date) ?? -Infinity) > (parseValidTimestampMs(best.match.date) ?? -Infinity) ? bundle : best);
    return normalizePlayerCohortKey(latest.match.playerName);
  }, [bundles, filter.playerCohort, profile]);
  const data = useMemo(() => bundles === null ? null : computeCareerAnalytics(bundles, { ...filter, playerCohort: cohort }, { playerProfile: profile }), [bundles, cohort, filter, profile]);
  const trendsData = useMemo(() => view !== 'trends' || bundles === null ? null : computeCareerAnalytics(
    bundles, { ...filter, playerCohort: cohort, statusFilter: 'COMPLETED_ONLY' }, { playerProfile: profile },
  ), [bundles, cohort, filter, profile, view]);

  function selectView(next: View) {
    const url = new URL(window.location.href);
    url.search = next === 'overview' ? '' : `tab=${next}`;
    window.history.replaceState(null, '', url);
    window.dispatchEvent(new Event('courtedge-tennis-view'));
  }

  function tabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    if (event.key === 'ArrowRight') next = (index + 1) % views.length;
    else if (event.key === 'ArrowLeft') next = (index + views.length - 1) % views.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = views.length - 1;
    else return;
    event.preventDefault();
    selectView(views[next].id);
    tabRefs.current[views[next].id]?.focus();
  }

  function update<Key extends keyof AnalyticsFilter>(key: Key, value: AnalyticsFilter[Key]) {
    setFilter((previous) => ({ ...previous, [key]: value }));
    setShowLimit(25);
  }

  function clear() {
    setFilter({});
    setShowLimit(25);
    setHistorySort('newest');
    setOpponentSearch('');
  }

  const active = data?.matches.filter(resumable) ?? [];
  const history = data?.matches.filter((match) => opponentLabel(match.normalizedOpponent).toLowerCase().includes(opponentSearch.trim().toLowerCase())) ?? [];
  if (historySort === 'wins' || historySort === 'losses') {
    const first = historySort === 'wins' ? 'WIN' : 'LOSS';
    history.sort((left, right) => Number(right.outcome.outcome === first) - Number(left.outcome.outcome === first));
  }
  const latestActive = active.reduce<CareerAnalytics['matches'][number] | null>((best, match) =>
    !best || (match.parsedDateMs ?? -Infinity) > (best.parsedDateMs ?? -Infinity) ? match : best, null);

  return <div className={`ce-page ${styles.workspace}`}>
    <header className={styles.header}>
      <h1 className="ce-title">My Tennis</h1>
      <p className="ce-muted">Match history and performance from this browser.</p>
    </header>
    <GuestModeBar />
    {source.state === 'loading' && <Loading />}
    {source.state === 'error' && <LoadError retry={source.retry} />}
    {bundles?.length === 0 && <div className={styles.empty}>
      <h2>No matches recorded yet</h2>
      <p className="ce-muted">Matches you score in GameTime appear here, or load a saved match file from your phone.</p>
      <div className={styles.actions}>
        <CourtLink href="/gametime" className="ce-primary ce-action">Start First Match</CourtLink>
        <UploadBackupButton onImported={source.retry} />
      </div>
    </div>}
    {bundles && bundles.length > 0 && data && <>
      {latestActive && view !== 'trends' && <aside className={styles.notice} aria-label="Resumable match">
        <p className="ce-muted text-xs">{dateLabel(latestActive.parsedDateMs)} · {formatRules(latestActive)}</p>
        <p className="font-semibold">{latestActive.displayPlayerName} vs {opponentLabel(latestActive.normalizedOpponent)} · {score(latestActive)}</p>
        <div className={styles.actions}><Status match={latestActive} />{active.length > 1 && <span className="ce-muted text-sm">{active.length - 1} other unfinished {active.length === 2 ? 'match' : 'matches'} in scope</span>}</div>
        <div className={styles.actions}>
          <CourtLink href="/gametime" className="ce-primary ce-action">Open GameTime</CourtLink>
          {latestActive.totalPoints > 0 && <MatchLink match={latestActive} />}
        </div>
      </aside>}
      <ScopeFilters data={data} filter={filter} cohort={cohort} view={view} update={update} clear={clear} />
      <div className="mt-3"><UploadBackupButton onImported={source.retry} /></div>
      {cohort === 'ALL' && data.cohorts.length > 1 && <p className="ce-muted mt-3 text-sm">This view combines records from all players on this device.</p>}
      <div role="tablist" aria-label="My Tennis views" className={styles.tabs}>
        {views.map(({ id, label }, index) => <button
          type="button" key={id} id={`my-tennis-${id}`} role="tab" aria-selected={view === id}
          aria-controls={`my-tennis-panel-${id}`} tabIndex={view === id ? 0 : -1}
          ref={(element) => { if (element) tabRefs.current[id] = element; }}
          onClick={() => selectView(id)} onKeyDown={(event) => tabKey(event, index)}
        >{label}{id === 'history' ? ` (${data.matchesRecorded})` : ''}</button>)}
      </div>
      {views.map(({ id }) => <div key={id} role="tabpanel" id={`my-tennis-panel-${id}`} aria-labelledby={`my-tennis-${id}`} hidden={view !== id} tabIndex={view === id ? 0 : -1}>
        {view === id && (badRange ? <p role="alert" className={styles.caution}>The end date must be on or after the start date.</p>
          : view !== 'trends' && data.matches.length === 0 ? <div className={styles.empty}><h2>No matches match these filters</h2><button type="button" className="ce-secondary ce-action" onClick={clear}>Clear filters</button></div>
          : <>
            {(data.integrity.orphanedRecords > 0 || data.integrity.anomalies > 0 || data.integrity.warnings.length > 0) && <p className={styles.caution}>Some records were incomplete or inconsistent. Compare these results with the original match log.</p>}
            {view === 'overview' && <Overview data={data} />}
            {view === 'history' && <Section title="Match history">
              <div className={styles.fields}>
                <label>Search displayed opponents<input type="search" className="ce-field" value={opponentSearch} onChange={(event) => { setOpponentSearch(event.target.value); setShowLimit(25); }} /></label>
                <label>Sort<select className="ce-field" value={historySort} onChange={(event) => {
                  const sort = event.target.value as HistorySort;
                  setHistorySort(sort);
                  update('sortOrder', sort === 'oldest' ? 'oldest' : 'newest');
                }}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="wins">Wins first</option><option value="losses">Losses first</option></select></label>
              </div>
              <p className="ce-muted text-sm" role="status">Showing {Math.min(showLimit, history.length)} of {history.length} matches</p>
              {history.length ? <ul className={styles.matchList}>{history.slice(0, showLimit).map((match) => <MatchRow key={match.match.id} match={match} />)}</ul>
                : <div className={styles.empty}><h3>No opponents match this search</h3><button type="button" className="ce-secondary ce-action" onClick={() => setOpponentSearch('')}>Clear search</button></div>}
              {history.length > showLimit && <button type="button" className="ce-secondary ce-action justify-self-start" onClick={() => setShowLimit((limit) => limit + 25)}>Show more matches</button>}
            </Section>}
            {view === 'trends' && trendsData && (trendsData.matches.length === 0
              ? <div className={styles.empty}><h2>No completed matches in this view</h2><p className="ce-muted">Finish a match to begin tracking trends.</p></div>
              : <PerformanceTrends data={trendsData} changeWindow={(size) => update('recentWindowSize', size)} showOpponent={(key) => {
              update('opponent', key);
              setOpponentSearch('');
              selectView('history');
              tabRefs.current.history?.focus();
            }} />)}
          </>
        )}
      </div>)}
    </>}
  </div>;
}
