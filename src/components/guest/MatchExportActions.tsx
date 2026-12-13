'use client';

import { useState } from 'react';
import { Copy, Download, Mail, Share2 } from 'lucide-react';
import { computeMatchAnalytics } from '@/lib/analytics';
import { loadAllMatchBundles, loadMatchBundleById } from '@/lib/analytics/loader';
import { exportCourtEdgeBackup } from '@/lib/guest/matchBackup';
import { buildMailtoHref, formatMatchShareSummary, shareMatchSummary } from '@/lib/guest/matchShare';

export function MatchExportActions({ matchId }: { matchId?: string | null }) {
  const [status, setStatus] = useState<string | null>(null);
  const [fallbackSummary, setFallbackSummary] = useState<{ subject: string; body: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function buildSummaryAndBackup() {
    const { filename, json } = await exportCourtEdgeBackup();
    const bundle = matchId ? await loadMatchBundleById(matchId) : (await loadAllMatchBundles()).at(0) ?? null;
    const analytics = bundle ? computeMatchAnalytics(bundle) : null;
    const text = analytics
      ? formatMatchShareSummary(analytics)
      : 'CourtEdge Match Backup attached.';
    const title = analytics
      ? `CourtEdge: ${analytics.displayPlayerName} vs ${analytics.normalizedOpponent}`
      : 'CourtEdge Match Summary';
    return { filename, json, title, text };
  }

  async function handleDownload() {
    setBusy(true);
    setStatus(null);
    try {
      const { filename, json } = await exportCourtEdgeBackup();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatus(`Saved ${filename} to Downloads.`);
    } catch {
      setStatus('Could not download match file.');
    } finally {
      setBusy(false);
    }
  }

  async function handleShare() {
    setBusy(true);
    setStatus(null);
    try {
      const { filename, json, title, text } = await buildSummaryAndBackup();
      const result = await shareMatchSummary({
        title,
        text,
        txtFilename: filename.replace(/\.json$/, '.txt'),
        backupJson: json,
      });
      if (result === 'shared') {
        setFallbackSummary(null);
        setStatus('Match summary shared.');
      } else if (result === 'fallback') {
        setFallbackSummary({ subject: title, body: text });
      }
    } catch {
      setStatus('Could not prepare match summary.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy() {
    if (!fallbackSummary) return;
    try {
      await navigator.clipboard.writeText(fallbackSummary.body);
      setStatus('Match summary copied to clipboard.');
    } catch {
      setStatus('Copy failed — use Email Summary instead.');
    }
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="ce-secondary ce-action" onClick={handleDownload} disabled={busy}>
          <Download size={15} aria-hidden="true" />
          Download Match File
        </button>
        <button type="button" className="ce-secondary ce-action" onClick={handleShare} disabled={busy}>
          <Share2 size={15} aria-hidden="true" />
          Text or Email Match
        </button>
      </div>
      {fallbackSummary && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <a
            href={buildMailtoHref(fallbackSummary.subject, fallbackSummary.body)}
            className="ce-secondary ce-action"
          >
            <Mail size={14} aria-hidden="true" />
            Email Summary
          </a>
          <button type="button" className="ce-secondary ce-action" onClick={handleCopy}>
            <Copy size={14} aria-hidden="true" />
            Copy Summary
          </button>
        </div>
      )}
      {status && (
        <p role="status" className="ce-muted text-xs">
          {status}
        </p>
      )}
    </div>
  );
}
