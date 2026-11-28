'use client';

interface MatchShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  matchId: string;
  token?: string;
}

export function MatchShareModal({ isOpen, onClose }: MatchShareModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-share-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-6">
        <h2 id="match-share-title" className="text-lg font-bold text-white">
          Live match sharing
        </h2>
        <p className="text-sm text-slate-400">
          Spectator and co-scorer links are unavailable. You can continue scoring on this device.
        </p>
        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white"
        >
          Close
        </button>
      </div>
    </div>
  );
}
