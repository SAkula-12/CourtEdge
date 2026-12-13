'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { computeCareerAnalytics, computeMatchAnalytics } from '@/lib/analytics';
import { loadAllMatchBundles } from '@/lib/analytics/loader';
import {
  DRILL_LIBRARY,
  generateSingleMatchCoachView,
  generateTrainingPlan,
  type DrillFocus,
} from '@/lib/ai/coachEngine';
import { checkAccountAuthenticated } from '@/lib/guest/guestGate';
import { CoachInsightCard } from '@/components/data/CoachInsightCard';
import { LoadError, Loading, Section, dateLabel, opponentLabel } from '@/components/data/TennisUI';
import { useLocalAnalytics } from '@/components/data/useLocalAnalytics';
import styles from '@/components/data/tennis.module.css';
import { useProfileStore } from '@/stores/profileStore';
import { CourtLink } from '@/lib/account-cache/CourtLink';

const FOCUS_FILTERS: readonly ('All' | DrillFocus)[] = [
  'All',
  'Serve',
  'Return',
  'Pressure/Clutch',
  'Momentum/Pacing',
  'Net/Aggression',
];

export default function LearnPage() {
  const [focusFilter, setFocusFilter] = useState<'All' | DrillFocus>('All');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [selectedMatchId, setSelectedMatchId] = useState<string>('');
  const load = useCallback(() => loadAllMatchBundles(), []);
  const source = useLocalAnalytics(load);
  const profile = useProfileStore((state) => state.profile);

  useEffect(() => {
    let active = true;
    checkAccountAuthenticated().then((ok) => {
      if (active) setIsAuthenticated(ok);
    });
    return () => { active = false; };
  }, []);

  const sortedBundles = useMemo(() => {
    if (source.state !== 'ready') return [];
    return [...source.data].sort((a, b) => Date.parse(b.match.date) - Date.parse(a.match.date));
  }, [source]);

  const defaultGuestMatch = useMemo(() => {
    return sortedBundles.find((b) => String(b.match.status).toUpperCase() === 'COMPLETED') ?? sortedBundles[0] ?? null;
  }, [sortedBundles]);

  const activeGuestBundle = useMemo(() => {
    if (sortedBundles.length === 0) return null;
    if (selectedMatchId) {
      const found = sortedBundles.find((b) => b.match.id === selectedMatchId);
      if (found) return found;
    }
    return defaultGuestMatch;
  }, [sortedBundles, selectedMatchId, defaultGuestMatch]);

  const guestMatchAnalytics = useMemo(
    () => (activeGuestBundle ? computeMatchAnalytics(activeGuestBundle, { playerProfile: profile }) : null),
    [activeGuestBundle, profile]
  );

  const guestSingleMatchView = useMemo(
    () => (!isAuthenticated ? generateSingleMatchCoachView(guestMatchAnalytics) : null),
    [isAuthenticated, guestMatchAnalytics]
  );

  const career = useMemo(
    () => (isAuthenticated && source.state === 'ready'
      ? computeCareerAnalytics(source.data, { statusFilter: 'COMPLETED_AND_ACTIVE' }, { playerProfile: profile })
      : null),
    [isAuthenticated, source, profile]
  );

  const plan = useMemo(() => (career ? generateTrainingPlan(career) : null), [career]);

  const filteredDrills = useMemo(() => {
    const library = plan?.drillLibrary ?? DRILL_LIBRARY;
    if (focusFilter === 'All') return library;
    return library.filter((d) => d.focus === focusFilter);
  }, [plan, focusFilter]);

  return (
    <div className={`ce-page ${styles.workspace}`}>
      <header className={styles.header}>
        <h1 className="ce-title">CourtEdge Coach &amp; Learn</h1>
        <p className="ce-muted">
          Deterministic, offline coaching insights and drill priorities derived from your local match telemetry.
        </p>
        {!isAuthenticated && (
          <p className="ce-muted text-xs">
            Guest Mode provides single-match AI Coach insights one match at a time.{' '}
            <CourtLink href="/account/login" className="underline">Log in or create a free CourtEdge account</CourtLink> to unlock multi-match trend coaching across all matches.
          </p>
        )}
      </header>

      {source.state === 'loading' ? (
        <Loading />
      ) : source.state === 'error' ? (
        <LoadError retry={source.retry} />
      ) : isAuthenticated && plan ? (
        <Section title="Top training priorities" intro={plan.summary}>
          {plan.sampleNote && <p className={styles.caution}>{plan.sampleNote}</p>}
          <div className="grid gap-3">
            {plan.priorities.map((insight) => (
              <CoachInsightCard key={insight.id} insight={insight} />
            ))}
          </div>
          {(!career?.hasData || career.matchesRecorded === 0) && (
            <div className={styles.actions}>
              <CourtLink href="/gametime" className="ce-primary ce-action">
                Start a match in GameTime
              </CourtLink>
            </div>
          )}
        </Section>
      ) : guestSingleMatchView && (
        <Section
          title="Single-match AI Coach"
          intro={guestMatchAnalytics
            ? `${guestMatchAnalytics.displayPlayerName} vs ${opponentLabel(guestMatchAnalytics.normalizedOpponent)} · ${dateLabel(guestMatchAnalytics.parsedDateMs)}`
            : 'Score a match in GameTime to unlock single-match coaching.'}
        >
          {sortedBundles.length > 1 && activeGuestBundle && (
            <label className={styles.field}>
              Select match to coach
              <select
                className="ce-field"
                value={activeGuestBundle.match.id}
                onChange={(e) => setSelectedMatchId(e.target.value)}
              >
                {sortedBundles.map((b) => {
                  const ms = Date.parse(b.match.date);
                  const dLabel = Number.isFinite(ms) ? dateLabel(ms) : 'Unknown date';
                  return (
                    <option key={b.match.id} value={b.match.id}>
                      {dLabel} · vs {opponentLabel(b.match.opponentName)} ({b.match.status})
                    </option>
                  );
                })}
              </select>
            </label>
          )}
          {guestSingleMatchView.sampleNote && (
            <p className={styles.caution}>{guestSingleMatchView.sampleNote}</p>
          )}
          <div className="grid gap-3">
            <CoachInsightCard insight={guestSingleMatchView.overall} />
            {guestSingleMatchView.priorities.map((insight) => (
              <CoachInsightCard key={insight.id} insight={insight} />
            ))}
          </div>
          {sortedBundles.length === 0 && (
            <div className={styles.actions}>
              <CourtLink href="/gametime" className="ce-primary ce-action">
                Start a match in GameTime
              </CourtLink>
            </div>
          )}
        </Section>
      )}

      <Section title="Drill library" intro="Filter targeted court drills by skill focus.">
        <div className={styles.actions} role="group" aria-label="Filter drills by focus">
          {FOCUS_FILTERS.map((focus) => (
            <button
              key={focus}
              type="button"
              className="ce-secondary ce-action"
              aria-pressed={focusFilter === focus}
              onClick={() => setFocusFilter(focus)}
            >
              {focus}
            </button>
          ))}
        </div>
        <div className={styles.dualGrid}>
          {filteredDrills.map((drill) => (
            <article key={drill.id} className={styles.panel}>
              <div className={styles.panelHead}>
                <h3>{drill.title}</h3>
                <span className={styles.badge}>{drill.focus} · {drill.durationMin} min</span>
              </div>
              <p className="text-sm">{drill.instructions}</p>
              <p className="ce-muted text-xs">Target: {drill.targetMetric}</p>
            </article>
          ))}
        </div>
      </Section>
    </div>
  );
}
