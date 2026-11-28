"use client";

import { useEffect, useState } from "react";
import { useMatchStore } from "@/stores/matchStore";
import { MatchSetupForm } from "@/components/gametime/MatchSetupForm";
import { ScoringInterface } from "@/components/gametime/ScoringInterface";
import { ArrowRight, Loader2 } from "lucide-react";
import { db } from "@/lib/db";
import type { DBMatch } from "@/lib/db";

export default function GametimePage() {
  const { phase, startSetup, recoverActiveMatch } = useMatchStore();
  const writeError = useMatchStore((state) => state.writeError);
  const [isHydrating, setIsHydrating] = useState(true);
  const [suspendedMatches, setSuspendedMatches] = useState<DBMatch[]>([]);
  const [resumeError, setResumeError] = useState(false);

  // Specification 4: Run exactly once on component mount to recover active session
  useEffect(() => {
    let isMounted = true;
    recoverActiveMatch().finally(() => {
      if (isMounted) {
        setIsHydrating(false);
      }
    });
    return () => {
      isMounted = false;
    };
  }, [recoverActiveMatch]);

  // Query Dexie for suspended matches (only when idle)
  useEffect(() => {
    if (phase !== 'IDLE' || isHydrating) return;

    const loadSuspended = async () => {
      try {
        const matches = await db.matches.where('status').equals('SUSPENDED').toArray();
        setSuspendedMatches(matches.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
      } catch {
        setSuspendedMatches([]);
      }
    };
    loadSuspended();
  }, [phase, isHydrating]);

  const handleResumeMatch = async (matchId: string) => {
    setResumeError(false);
    if (!(await recoverActiveMatch(matchId))) setResumeError(true);
  };

  if (isHydrating) {
    return (
      <div className="ce-page">
        <p role="status" className="ce-muted flex items-center gap-2 text-sm">
          <Loader2 aria-hidden="true" size={16} className="animate-spin motion-reduce:animate-none" />
          Checking for an active match…
        </p>
      </div>
    );
  }

  const writeAlert = writeError && (
    <p role="alert" className="mx-auto my-3 max-w-3xl rounded-md border border-[var(--ce-border)] px-4 py-3 text-sm text-[var(--ce-warning)]">
      {writeError}
    </p>
  );

  if (phase === "IDLE") {
    if (suspendedMatches.length === 0) {
      return <>{writeAlert}<MatchSetupForm /></>;
    }

    return (
      <div className="ce-page">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <h1 className="ce-title">GameTime</h1>
          <button onClick={startSetup} className="ce-secondary min-h-11 px-4 text-sm">
            New match
          </button>
        </header>
        {writeAlert}
        <section aria-labelledby="paused-matches" className="border-t border-[var(--ce-border)] pt-4">
          <h2 id="paused-matches" className="text-lg font-semibold">Paused matches</h2>
          {resumeError && <p role="alert" className="mt-2 text-sm text-[var(--ce-danger)]">Could not resume this match. Try again.</p>}
          <ul className="mt-3 divide-y divide-[var(--ce-border)]">
            {suspendedMatches.map((match) => (
              <li key={match.id}>
                <button
                  onClick={() => handleResumeMatch(match.id)}
                  className="flex min-h-16 w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left hover:bg-[var(--ce-surface-raised)]"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{match.playerName} vs {match.opponentName}</span>
                    <span className="ce-muted mt-1 block truncate text-xs"><time dateTime={match.date}>{new Date(match.date).toLocaleDateString()}</time> · {match.surface || "Unknown surface"}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-sm font-medium">
                    Resume <ArrowRight aria-hidden="true" size={16} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    );
  }

  // Setup phase
  if (phase === "SETUP") {
    return <>{writeAlert}<MatchSetupForm /></>;
  }

  // Playing / Point Detail / Finished
  return <>{writeAlert}<ScoringInterface /></>;
}
