'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Download, Smartphone, Share, X } from 'lucide-react';
import { exportCourtEdgeBackup } from '@/lib/guest/matchBackup';
import { isGuestSession, subscribeGuestSession } from '@/lib/guest/guestSession';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function GuestModeBar() {
  const guestActive = useSyncExternalStore(subscribeGuestSession, isGuestSession, () => false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installOpen, setInstallOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  useEffect(() => {
    if (!installOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInstallOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [installOpen]);

  async function handleDownload() {
    setBusy(true);
    setStatusMsg(null);
    try {
      const { filename, json } = await exportCourtEdgeBackup();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setStatusMsg(`Saved ${filename} to Downloads.`);
    } catch {
      setStatusMsg('Could not export local match file.');
    } finally {
      setBusy(false);
    }
  }

  async function handleNativeInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setDeferredPrompt(null);
      setInstallOpen(false);
    }
  }

  return (
    <aside
      aria-label="Guest Mode and Local Backup"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 mb-4"
      style={{ borderColor: 'var(--ce-border)', background: 'var(--ce-surface)' }}
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold">
          {guestActive ? 'Guest Mode (Local Device)' : 'Local Match Backup & App'}
        </p>
        <p className="ce-muted text-xs" role="status">
          {statusMsg ?? 'Matches stay on this device. Save a backup file before clearing browser data or installing on iOS.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="ce-secondary ce-action"
          onClick={handleDownload}
          disabled={busy}
        >
          <Download size={15} aria-hidden="true" />
          Save Match File to Phone
        </button>
        <button
          type="button"
          className="ce-secondary ce-action"
          onClick={() => setInstallOpen(true)}
        >
          <Smartphone size={15} aria-hidden="true" />
          Install App
        </button>
      </div>

      {installOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install CourtEdge App"
          onClick={(e) => { if (e.target === e.currentTarget) setInstallOpen(false); }}
        >
          <div
            className="w-full max-w-md rounded-xl border p-5 grid gap-4"
            style={{ background: 'var(--ce-canvas)', borderColor: 'var(--ce-border)', color: 'var(--ce-text)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold flex items-center gap-2">
                <Smartphone size={18} aria-hidden="true" /> Install CourtEdge on Home Screen
              </h2>
              <button
                type="button"
                onClick={() => setInstallOpen(false)}
                className="ce-secondary ce-action p-2"
                aria-label="Close install instructions"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            {deferredPrompt && (
              <div className="grid gap-2">
                <button type="button" className="ce-primary ce-action justify-center" onClick={handleNativeInstall}>
                  Install App Now
                </button>
              </div>
            )}

            <div className="grid gap-2 text-sm">
              <p className="font-semibold flex items-center gap-1.5">
                <Share size={15} aria-hidden="true" /> iOS Safari (iPhone / iPad)
              </p>
              <ol className="list-decimal pl-5 grid gap-1 ce-muted text-xs">
                <li>Tap <strong>Save Match File to Phone</strong> first if you already scored matches in Safari.</li>
                <li>Tap the Safari <strong>Share</strong> button, then choose <strong>Add to Home Screen</strong>.</li>
                <li>Open the new CourtEdge Home Screen icon and tap <strong>Upload Saved Match File</strong> in My Tennis.</li>
              </ol>
            </div>

            <div className="grid gap-1 text-xs ce-muted">
              <p className="font-semibold" style={{ color: 'var(--ce-text)' }}>Android / Desktop Chrome</p>
              <p>Use the browser menu &rarr; <strong>Install app</strong> / <strong>Add to Home screen</strong>, or tap Install App Now above when available.</p>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
