'use client';

import { useRef, useState, useSyncExternalStore } from 'react';
import QRCode from 'react-qr-code';
import { Copy, Download, QrCode } from 'lucide-react';

const DEFAULT_TOURNAMENT_URL = 'https://court-edge-lilac.vercel.app/?guest=1';
const emptySubscribe = () => () => {};

function getTournamentGuestUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_TOURNAMENT_URL;
  const { origin, hostname } = window.location;
  if (hostname === 'localhost' || hostname === '127.0.0.1' || origin === 'https://court-edge-lilac.vercel.app') {
    return DEFAULT_TOURNAMENT_URL;
  }
  return `${origin}/?guest=1`;
}

export function TournamentQRCard() {
  const guestUrl = useSyncExternalStore(emptySubscribe, getTournamentGuestUrl, () => DEFAULT_TOURNAMENT_URL);
  const qrWrapRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function handleDownloadPng() {
    const svg = qrWrapRef.current?.querySelector('svg');
    if (!svg) return;
    try {
      const serializer = new XMLSerializer();
      const svgStr = serializer.serializeToString(svg);
      const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
      const svgUrl = URL.createObjectURL(svgBlob);

      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to render QR image'));
        img.src = svgUrl;
      });

      const size = 512;
      const pad = 48;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, pad, pad, size - pad * 2, size - pad * 2);
      URL.revokeObjectURL(svgUrl);

      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = 'courtedge-tournament-qr.png';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setStatus('Saved courtedge-tournament-qr.png.');
    } catch {
      setStatus('Could not export QR PNG.');
    }
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(guestUrl);
      setStatus('Guest link copied to clipboard.');
    } catch {
      setStatus('Copy failed — share URL: ' + guestUrl);
    }
  }

  return (
    <section
      id="tournament-qr"
      aria-labelledby="tournament-qr-title"
      className="rounded-xl border p-4 sm:p-5 grid gap-4"
      style={{ borderColor: 'var(--ce-border)', background: 'var(--ce-surface)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="tournament-qr-title" className="text-lg font-semibold flex items-center gap-2">
          <QrCode size={18} aria-hidden="true" />
          Share CourtEdge (Tournament QR)
        </h2>
        <span className="ce-muted text-xs break-all">{guestUrl}</span>
      </div>

      <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)] items-center">
        <div
          ref={qrWrapRef}
          className="bg-white p-3.5 rounded-xl border border-[#c9d4ca] justify-self-start"
          aria-label="QR code to open CourtEdge Guest Mode"
        >
          <QRCode value={guestUrl} size={168} bgColor="#ffffff" fgColor="#101512" level="M" />
        </div>

        <div className="grid gap-3 min-w-0">
          <ol className="list-decimal pl-5 grid gap-1.5 text-sm">
            <li>Scan to open instantly &mdash; no sign-up needed.</li>
            <li>Tap points courtside &amp; save match.</li>
            <li>Text/email match file or create a free account.</li>
          </ol>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={handleDownloadPng} className="ce-primary ce-action">
              <Download size={15} aria-hidden="true" />
              Download QR PNG
            </button>
            <button type="button" onClick={handleCopyLink} className="ce-secondary ce-action">
              <Copy size={15} aria-hidden="true" />
              Copy Guest Link
            </button>
          </div>

          {status && (
            <p role="status" className="text-xs text-[var(--ce-success)]">
              {status}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
