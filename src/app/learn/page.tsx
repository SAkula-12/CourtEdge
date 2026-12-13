'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { computeCareerAnalytics } from '@/lib/analytics';
import { loadAllMatchBundles } from '@/lib/analytics/loader';
import { generateTrainingPlan, type DrillFocus } from '@/lib/ai/coachEngine';
import { checkAccountAuthenticated } from '@/lib/guest/guestGate';
import { CoachInsightCard } from '@/components/data/CoachInsightCard';
import { LoadError, Loading, Section } from '@/components/data/TennisUI';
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

  const scopedBundles = useMemo(() => {
    if (source.state !== 'ready') return null;
    if (isAuthenticated || source.data.length <= 1) return source.data;
    const sorted = [...source.data].sort((a, b) => Date.parse(b.match.date) - Date.parse(a.match.date));
    return sorted.slice(0, 1);
  }, [source, isAuthenticated]);

  const career = useMemo(
    () => (scopedBundles ? computeCareerAnalytics(scopedBundles, { statusFilter: 'COMPLETED_AND_ACTIVE' }, { playerProfile: profile }) : null),
    [scopedBundles, profile]
  );

  const plan = useMemo(() => (career ? generateTrainingPlan(career) : null), [career]);

  const filteredDrills = useMemo(() => {
    if (!plan) return [];
    if (focusFilter === 'All') return plan.drillLibrary;
    return plan.drillLibrary.filter((d) => d.focus === focusFilter);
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
            Guest Mode scopes AI Coach to your single active match.{' '}
            <CourtLink href="/account/login" className="underline">Log in or create a free account</CourtLink> to unlock multi-match trend coaching.
          </p>
        )}
      </header>

      {source.state === 'loading' ? (
        <Loading />
      ) : source.state === 'error' ? (
        <LoadError retry={source.retry} />
      ) : plan && (
        <>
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
        </>
      )}
    </div>
  );
}
