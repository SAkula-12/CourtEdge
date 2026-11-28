"use client";

import { useEffect, useState, useCallback } from "react";
import { useMatchStore } from "@/stores/matchStore";
import { db } from "@/lib/db";
import type { DBPoint, DBSet } from "@/lib/db";
import { Activity, ChevronDown, ChevronUp, History, MessageSquare } from "lucide-react";

const POINT_LABELS = ["0", "15", "30", "40"] as const;

interface TimelineItem {
  id: string;
  pointNumber: number;
  setNumber: number;
  gameNumber: number;
  scoreContext: string;
  winnerName: string;
  winnerSide: "PLAYER" | "OPPONENT";
  classificationLabel: string;
  shotTypeLabel?: string;
  note?: string;
  flags: string[];
  timestamp: string;
  server: "PLAYER" | "OPPONENT";
}

function formatClassification(cls: string): string {
  if (!cls) return "Point";
  return cls
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (l) => l.toUpperCase());
}

function formatShotType(shot?: string): string {
  if (!shot) return "";
  return shot
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (l) => l.toUpperCase());
}

export function PlayByPlayTimeline() {
  const matchId = useMatchStore((s) => s.matchId);
  const setup = useMatchStore((s) => s.setup);
  const score = useMatchStore((s) => s.score);
  const pointsInGame = useMatchStore((s) => s.pointsInGame);

  const [items, setItems] = useState<TimelineItem[]>([]);
  const [isExpanded, setIsExpanded] = useState(true);
  const [expandedPointIds, setExpandedPointIds] = useState<Record<string, boolean>>({});

  const playerName = setup?.playerName || "Player";
  const opponentName = setup?.opponentName || "Opponent";

  const loadTimeline = useCallback(async () => {
    if (!matchId) return;

    try {
      const sets = await db.sets.where("matchId").equals(matchId).sortBy("setNumber");
      const games = await db.games.where("matchId").equals(matchId).sortBy("gameNumber");
      const points = await db.points.where("matchId").equals(matchId).sortBy("pointNumber");

      const setsMap = new Map<string, DBSet>();
      sets.forEach((s) => setsMap.set(s.id, s));

      const pointsByGame = new Map<string, DBPoint[]>();
      points.forEach((pt) => {
        const list = pointsByGame.get(pt.gameId) || [];
        list.push(pt);
        pointsByGame.set(pt.gameId, list);
      });

      const timeline: TimelineItem[] = [];

      games.forEach((game) => {
        const gamePts = pointsByGame.get(game.id) || [];
        const setObj = setsMap.get(game.setId);
        const setNumber = setObj?.setNumber || 1;

        let p1Pts = 0;
        let p2Pts = 0;

        gamePts.forEach((pt) => {
          let scoreStr = "";
          if (game.isTiebreak) {
            scoreStr = `${p1Pts}-${p2Pts}`;
          } else {
            if (p1Pts >= 3 && p2Pts >= 3 && p1Pts === p2Pts) {
              scoreStr = "40-40 (Deuce)";
            } else if (p1Pts >= 3 && p2Pts >= 3 && p1Pts !== p2Pts) {
              scoreStr = p1Pts > p2Pts ? "Ad-In" : "Ad-Out";
            } else {
              const p1Label = p1Pts <= 3 ? POINT_LABELS[p1Pts] : "40";
              const p2Label = p2Pts <= 3 ? POINT_LABELS[p2Pts] : "40";
              scoreStr = `${p1Label}-${p2Label}`;
            }
          }

          let parsedFlags: string[] = [];
          if (pt.flags) {
            try {
              parsedFlags = JSON.parse(pt.flags);
            } catch {
              // Older records may contain unreadable flag metadata.
            }
          }

          timeline.push({
            id: pt.id,
            pointNumber: pt.pointNumber,
            setNumber,
            gameNumber: game.gameNumber,
            scoreContext: `Set ${setNumber}, Game ${game.gameNumber} (${scoreStr})`,
            winnerName: pt.winner === "PLAYER" ? playerName : opponentName,
            winnerSide: pt.winner,
            classificationLabel: formatClassification(pt.classification),
            shotTypeLabel: formatShotType(pt.shotType),
            note: pt.note,
            flags: parsedFlags,
            timestamp: pt.timestamp,
            server: pt.server,
          });

          if (pt.winner === "PLAYER") p1Pts++;
          else p2Pts++;
        });
      });

      timeline.sort((a, b) =>
        b.setNumber - a.setNumber || b.gameNumber - a.gameNumber || b.pointNumber - a.pointNumber
      );
      setItems(timeline);
    } catch (err) {
      console.error("Failed to load play-by-play timeline:", err);
    }
  }, [matchId, playerName, opponentName]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadTimeline();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadTimeline, pointsInGame, score]);

  if (!matchId) return null;

  return (
    <div className="bg-[var(--ce-surface)] border border-[var(--ce-border)] rounded-md overflow-hidden  mt-6">
      {/* Header Bar */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
        className="w-full min-h-11 px-3 py-3 flex items-center justify-between bg-[var(--ce-surface)] border-b border-[var(--ce-border)] hover:bg-[var(--ce-surface)] transition-colors text-left"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-[var(--ce-surface-raised)] border border-[var(--ce-border)] flex items-center justify-center text-[var(--ce-text-muted)]">
            <Activity size={15} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[var(--ce-text)] tracking-wide flex items-center gap-2">
              Point history
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--ce-surface-raised)] text-[var(--ce-text-muted)] border border-[var(--ce-border)]">
                {items.length} {items.length === 1 ? "Point" : "Points"}
              </span>
            </h3>

          </div>
        </div>
        <div className="text-[var(--ce-text-muted)] hover:text-[var(--ce-text)] transition-colors">
          {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </div>
      </button>

      {/* Timeline List */}
      {isExpanded && (
        <div className="p-4 max-h-80 overflow-y-auto space-y-3 scrollbar-thin scrollbar-thumb-slate-700">
          {items.length === 0 ? (
            <div className="py-8 text-center text-[var(--ce-text-muted)] text-xs">
              <History size={24} className="mx-auto mb-2 opacity-40" />
              No points recorded.
            </div>
          ) : (
            items.map((item) => {
              const isPointExpanded = !!expandedPointIds[item.id];
              return (
              <div
                key={item.id}
                className="border-t border-[var(--ce-border)] py-2"
              >
                <button
                  type="button"
                  aria-expanded={isPointExpanded}
                  onClick={() => setExpandedPointIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                  className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md text-left text-sm hover:bg-[var(--ce-surface-raised)]"
                >
                  <span className="min-w-0 break-words font-medium">{item.winnerName} · {item.scoreContext}</span>
                  <span className="flex shrink-0 items-center gap-2 ce-muted">
                    Game {item.gameNumber}, point {item.pointNumber}
                    {isPointExpanded ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
                  </span>
                </button>

                {/* Main Row: Winner & Classification */}
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    {item.flags && item.flags.map((flag) => {
                      let flagColor = "bg-[var(--ce-surface-raised)] text-[var(--ce-text-muted)] border-[var(--ce-border)]";
                      if (flag === "CRITICAL") flagColor = "bg-[var(--ce-surface-raised)] text-[var(--ce-danger)] border-[var(--ce-border)]";
                      else if (flag === "IMPORTANT") flagColor = "bg-[var(--ce-surface-raised)] text-[var(--ce-warning)] border-[var(--ce-border)]";
                      else if (flag === "WORTH REVIEWING") flagColor = "bg-[var(--ce-surface-raised)] text-[var(--ce-warning)] border-[var(--ce-border)]";
                      else if (flag === "SYSTEM DETECTED") flagColor = "bg-[var(--ce-surface-raised)] text-[var(--ce-text-muted)] border-[var(--ce-border)]";

                      return (
                        <span key={flag} className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${flagColor}`}>
                          {flag}
                        </span>
                      );
                    })}
                    {item.note && !isPointExpanded && (
                      <MessageSquare size={14} className="text-[var(--ce-text-muted)]" />
                    )}
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--ce-surface-raised)] text-[var(--ce-text-muted)] border border-[var(--ce-border)]">
                      {item.classificationLabel}
                    </span>
                    {item.shotTypeLabel && (
                      <span className="px-2 py-1 rounded-full text-xs font-medium bg-[var(--ce-surface-raised)] text-[var(--ce-text-muted)] border border-[var(--ce-border)]">
                        {item.shotTypeLabel}
                      </span>
                    )}
                  </div>
                </div>

                {/* Point Note Callout */}
                {item.note && (
                  <div className="mt-1 flex items-start gap-1.5 text-xs text-[var(--ce-text-muted)] bg-[var(--ce-surface)] px-2.5 py-1.5 rounded-lg border border-[var(--ce-border)]">
                    <MessageSquare size={13} className="text-[var(--ce-text-muted)] shrink-0 mt-0.5" />
                    <span className={`italic ${isPointExpanded ? "" : "line-clamp-1"}`}>{item.note}</span>
                  </div>
                )}

                {/* Expanded Details */}
                {isPointExpanded && (
                  <div className="mt-2 pt-2 border-t border-[var(--ce-border)] flex flex-col gap-1 text-[11px] text-[var(--ce-text-muted)]">
                    <div className="flex justify-between">
                      <span>Logged: {new Date(item.timestamp).toLocaleTimeString()}</span>
                      <span>Server: {item.server === "PLAYER" ? playerName : opponentName}</span>
                    </div>
                    {item.shotTypeLabel && (
                      <div>Shot Breakdown: {item.shotTypeLabel}</div>
                    )}
                  </div>
                )}
              </div>
            );
            })
          )}
        </div>
      )}
    </div>
  );
}
