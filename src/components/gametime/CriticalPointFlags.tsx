"use client";

import { useMatchStore } from "@/stores/matchStore";
import type { CriticalPointFlagType } from "@/models/types";
import { Flag, AlertTriangle, Star, Eye } from "lucide-react";
import { triggerHaptic } from "@/lib/haptics";

const FLAG_OPTIONS: {
  type: CriticalPointFlagType;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  activeClasses: string;
  inactiveClasses: string;
}[] = [
  {
    type: "IMPORTANT",
    label: "Important",
    icon: Star,
    activeClasses: "bg-[var(--ce-surface-raised)] border-[var(--ce-border)] text-[var(--ce-warning)]  ",
    inactiveClasses: "bg-[var(--ce-surface)] border-[var(--ce-border)] text-[var(--ce-text-muted)] hover:border-[var(--ce-border)] hover:text-[var(--ce-warning)]",
  },
  {
    type: "CRITICAL",
    label: "Critical",
    icon: AlertTriangle,
    activeClasses: "bg-[var(--ce-surface-raised)] border-[var(--ce-border)] text-[var(--ce-danger)]  ",
    inactiveClasses: "bg-[var(--ce-surface)] border-[var(--ce-border)] text-[var(--ce-text-muted)] hover:border-[var(--ce-border)] hover:text-[var(--ce-danger)]",
  },
  {
    type: "WORTH_REVIEWING",
    label: "Review",
    icon: Eye,
    activeClasses: "bg-purple-500/20 border-purple-500 text-purple-400  ",
    inactiveClasses: "bg-[var(--ce-surface)] border-[var(--ce-border)] text-[var(--ce-text-muted)] hover:border-purple-500/50 hover:text-purple-500/70",
  },
];

export function CriticalPointFlags() {
  const pendingFlags = useMatchStore((s) => s.pendingPointFlags);
  const toggleFlag = useMatchStore((s) => s.togglePointFlag);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--ce-text-muted)]">
        <Flag size={12} />
        <span>Flag this point</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {FLAG_OPTIONS.map((opt) => {
          const isActive = pendingFlags.includes(opt.type);
          const Icon = opt.icon;
          return (
            <button
              key={opt.type}
              onClick={() => { triggerHaptic(); toggleFlag(opt.type); }}
              className={`flex min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all duration-200 ${
                isActive ? opt.activeClasses : opt.inactiveClasses
              }`}
            >
              <Icon size={13} />
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
