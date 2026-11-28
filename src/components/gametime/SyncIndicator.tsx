import { HardDrive } from "lucide-react";

export function SyncIndicator() {
  return (
    <span className="flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-300">
      <HardDrive size={13} aria-hidden="true" />
      Local storage
    </span>
  );
}
