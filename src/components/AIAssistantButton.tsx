'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Sparkles, X, ArrowRight } from 'lucide-react';
import { computeCareerAnalytics } from '@/lib/analytics';
import { loadAllMatchBundles } from '@/lib/analytics/loader';
import { generateTrainingPlan } from '@/lib/ai/coachEngine';
import { useLocalAnalytics } from '@/components/data/useLocalAnalytics';
import { CoachInsightCard } from '@/components/data/CoachInsightCard';
import { CourtLink } from '@/lib/account-cache/CourtLink';
import { useProfileStore } from '@/stores/profileStore';

export function AIAssistantButton() {
  const [open, setOpen] = useState(false);
  const load = useCallback(() => loadAllMatchBundles(), []);
  const source = useLocalAnalytics(load);
  const profile = useProfileStore((state) => state.profile);

  const plan = useMemo(() => {
    if (source.state !== 'ready') return null;
    const career = computeCareerAnalytics(source.data, { statusFilter: 'COMPLETED_AND_ACTIVE' }, { playerProfile: profile });
    return generateTrainingPlan(career);
  }, [source, profile]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="ce-primary fixed bottom-20 md:bottom-8 right-4 md:right-8 p-3.5 rounded-full shadow-lg z-40 flex items-center justify-center"
        aria-label="Open CourtEdge AI Coach summary"
        aria-expanded={open}
      >
        <Sparkles size={22} aria-hidden="true" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/50"
          role="dialog"
          aria-modal="true"
          aria-label="AI Coach Summary"
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
          <div
            className="w-full max-w-md h-full overflow-y-auto p-5 flex flex-col gap-4 border-l"
            style={{ background: 'var(--ce-canvas)', borderColor: 'var(--ce-border)', color: 'var(--ce-text)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Sparkles size={18} aria-hidden="true" /> AI Coach Summary
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="ce-secondary ce-action p-2"
                aria-label="Close AI Coach summary"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            {plan ? (
              <>
                <p className="text-sm ce-muted">{plan.summary}</p>
                {plan.priorities[0] && <CoachInsightCard insight={plan.priorities[0]} />}
              </>
            ) : (
              <p className="text-sm ce-muted">Loading local match telemetry…</p>
            )}

            <CourtLink
              href="/learn"
              onClick={() => setOpen(false)}
              className="ce-primary ce-action mt-auto justify-center"
            >
              Open Coach &amp; Learn Hub <ArrowRight size={16} aria-hidden="true" />
            </CourtLink>
          </div>
        </div>
      )}
    </>
  );
}
