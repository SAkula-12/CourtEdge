import { HardDrive } from "lucide-react";

export function SyncIndicator() {
  return (
    <span className="flex items-center gap-2 px-1 text-xs text-[var(--ce-text-muted)]">
      <HardDrive size={13} aria-hidden="true" />
      On this device
    </span>
  );
}
