"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { liveQuery } from "dexie";
import { db, type DBMatch } from "@/lib/db";

const statusLabels = {
  IN_PROGRESS: "In progress",
  SUSPENDED: "Suspended",
  COMPLETED: "Completed",
  ABANDONED: "Abandoned",
};

type ActivityRow = Pick<DBMatch, "id" | "date" | "surface" | "status">;
type Activity = { matches: ActivityRow[]; canResume: boolean } | { error: true } | null;

function activityRow(match: DBMatch): ActivityRow[] {
  const { id, date, surface, status } = match;
  if (typeof id !== "string" || id.length === 0 || id.length > 128 ||
      typeof date !== "string" || date.length > 48 || !Number.isFinite(Date.parse(date)) ||
      typeof status !== "string" || !Object.hasOwn(statusLabels, status)) return [];
  return [{ id, date, status, surface: typeof surface === "string" ? surface.trim().slice(0, 40) : "" }];
}

export default function Home() {
  const [activity, setActivity] = useState<Activity>(null);

  useEffect(() => {
    const subscription = liveQuery(async () => {
      const [recent, resumable] = await Promise.all([
        db.matches.orderBy("date").reverse().limit(5).toArray(),
        db.matches.where("status").anyOf("IN_PROGRESS", "SUSPENDED").first(),
      ]);
      return { matches: recent.flatMap(activityRow), canResume: Boolean(resumable && activityRow(resumable).length) };
    }).subscribe({
      next: setActivity,
      error: () => setActivity({ error: true }),
    });
    return () => subscription.unsubscribe();
  }, []);

  const matches = activity && "matches" in activity ? activity.matches : [];
  const canResume = activity && "matches" in activity && activity.canResume;

  return (
    <div className="ce-page ce-home">
      <h1 className="ce-title">Home</h1>
      <section className="ce-home-start" aria-labelledby="home-scoring">
        <div>
          <h2 id="home-scoring">{canResume ? "Pick up your match" : "Ready to play?"}</h2>
          <p className="ce-muted">{canResume ? "Your match is saved on this device." : "Set the rules and keep score courtside."}</p>
        </div>
        <Link href="/gametime" className="ce-primary ce-action">
          {canResume ? "Resume scoring" : "Start a match"} <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </section>
      <section className="ce-activity" aria-labelledby="recent-matches">
        <div className="ce-section-heading">
          <h2 id="recent-matches">Recent matches</h2>
          <span className="ce-muted">On this device</span>
        </div>
        {!activity && <p role="status" className="ce-empty-row">Checking match history…</p>}
        {activity && "error" in activity && <p role="status" className="ce-empty-row">Match history could not be loaded.</p>}
        {activity && "matches" in activity && matches.length === 0 && (
          <p className="ce-empty-row">Your recorded matches will appear here.</p>
        )}
        {matches.length > 0 && (
          <ul className="ce-activity-list">
            {matches.map((match) => {
              const date = new Date(match.date);
              const label = Number.isFinite(date.valueOf()) ? date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Unknown date";
              return (
                <li key={match.id}>
                  <span>{label}</span>
                  <span className="ce-muted">{match.surface || "—"}</span>
                  <span>{statusLabels[match.status]}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
