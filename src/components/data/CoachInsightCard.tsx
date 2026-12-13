'use client';

import { Sparkles, CheckCircle2, AlertTriangle, Target, ArrowRight } from 'lucide-react';
import type { CoachInsight, CoachSeverity } from '@/lib/ai/coachEngine';
import { CourtLink } from '@/lib/account-cache/CourtLink';
import styles from './tennis.module.css';

function SeverityBadge({ severity }: { severity: CoachSeverity }) {
  if (severity === 'strength') {
    return (
      <span className={styles.badge} style={{ borderColor: 'var(--ce-success)', color: 'var(--ce-success)' }}>
        <CheckCircle2 size={12} aria-hidden="true" /> Strength
      </span>
    );
  }
  if (severity === 'priority') {
    return (
      <span className={styles.badge} style={{ borderColor: 'var(--ce-danger)', color: 'var(--ce-danger)' }}>
        <AlertTriangle size={12} aria-hidden="true" /> Priority
      </span>
    );
  }
  return (
    <span className={styles.badge} style={{ borderColor: 'var(--ce-warning)', color: 'var(--ce-warning)' }}>
      <Target size={12} aria-hidden="true" /> Watch
    </span>
  );
}

export function CoachInsightCard({ insight, actionHref, actionLabel }: { insight: CoachInsight; actionHref?: string; actionLabel?: string }) {
  return (
    <aside className={styles.coachCard} aria-label={`Coach insight: ${insight.headline}`}>
      <div className={styles.coachHead}>
        <span className={styles.coachTitle}>
          <Sparkles size={15} aria-hidden="true" />
          <strong>{insight.headline}</strong>
        </span>
        <SeverityBadge severity={insight.severity} />
      </div>
      <ul className={styles.coachEvidence}>
        {insight.evidence.map((item, idx) => (
          <li key={idx} className="text-xs ce-muted">{item}</li>
        ))}
      </ul>
      <p className="text-sm"><strong>Tactical cue:</strong> {insight.tacticalCue}</p>
      <details className={styles.disclosure}>
        <summary>Recommended drill: {insight.recommendedDrill.title} ({insight.recommendedDrill.durationMin} min)</summary>
        <div className={styles.coachDrillBody}>
          <p className="text-xs ce-muted">Focus: {insight.recommendedDrill.focus} · Target: {insight.recommendedDrill.targetMetric}</p>
          <p className="text-sm">{insight.recommendedDrill.instructions}</p>
        </div>
      </details>
      {actionHref && actionLabel && (
        <div className={styles.actions}>
          <CourtLink href={actionHref} className="ce-secondary ce-action">
            {actionLabel} <ArrowRight size={14} aria-hidden="true" />
          </CourtLink>
        </div>
      )}
    </aside>
  );
}
