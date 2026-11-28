"use client";

import { useMatchStore } from "@/stores/matchStore";
import { AlertTriangle, Zap, Trophy, Shield, X } from "lucide-react";

const PRESSURE_CONFIG = {
  BREAK_POINT: {
    label: "Break Point",
    description: "Receiver can break serve",
    icon: Zap,
    textColor: "text-[var(--ce-warning)]",
    iconColor: "text-[var(--ce-warning)]",
  },
  BREAK_POINT_AGAINST: {
    label: "Break Point Against",
    description: "Opponent can break your serve",
    icon: Shield,
    textColor: "text-[var(--ce-warning)]",
    iconColor: "text-[var(--ce-warning)]",
  },
  SET_POINT: {
    label: "Set Point",
    description: "This point could decide the set",
    icon: AlertTriangle,
    textColor: "text-[var(--ce-warning)]",
    iconColor: "text-[var(--ce-warning)]",
  },
  MATCH_POINT: {
    label: "Match Point",
    description: "This point could decide the match",
    icon: Trophy,
    textColor: "text-[var(--ce-danger)]",
    iconColor: "text-[var(--ce-danger)]",
  },
} as const;

export function PressurePrompt() {
  const pressureContext = useMatchStore((s) => s.pressureContext);
  const dismissed = useMatchStore((s) => s.pressurePromptDismissed);
  const dismiss = useMatchStore((s) => s.dismissPressurePrompt);
  const toggleFlag = useMatchStore((s) => s.togglePointFlag);
  const pendingFlags = useMatchStore((s) => s.pendingPointFlags);

  if (!pressureContext || dismissed) return null;

  const config = PRESSURE_CONFIG[pressureContext];
  const Icon = config.icon;
  const alreadyFlagged = pendingFlags.includes("SYSTEM_DETECTED");

  return (
    <div
      className="relative border-l-2 border-[var(--ce-warning)] py-2 pl-3 pr-12"
    >
      <button
        onClick={dismiss}
        aria-label="Dismiss pressure prompt"
        className="absolute top-0 right-0 ce-scoring-tool"
      >
        <X size={14} />
      </button>

      <div className="flex items-start gap-3">
        <div className={`mt-0.5 ${config.iconColor}`}>
          <Icon size={18} />
        </div>
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-bold ${config.textColor}`}>{config.label}</p>
          <p className="text-xs text-[var(--ce-text-muted)] mt-0.5">{config.description}</p>
          <button
            onClick={() => {
              if (!alreadyFlagged) toggleFlag("SYSTEM_DETECTED");
              dismiss();
            }}
            className={`mt-2 min-h-11 text-xs font-medium px-3 rounded-lg border transition-all ${
              alreadyFlagged
                ? "bg-[var(--ce-surface-raised)] border-[var(--ce-border)] text-[var(--ce-success)]"
                : "bg-white/5 border-[var(--ce-border)] text-[var(--ce-text-muted)] hover:bg-white/10 hover:border-[var(--ce-border)]"
            }`}
          >
            {alreadyFlagged ? "Flagged" : "Flag pressure point"}
          </button>
        </div>
      </div>
    </div>
  );
}
