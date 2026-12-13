import type { MatchAnalytics } from '../analytics/types';
import { generateOverallMatchSummary } from '../ai/coachEngine';

export function formatMatchShareSummary(analytics: MatchAnalytics): string {
  const c = analytics.classifications;
  const s = analytics.serveReturn.servicePoints;
  const serveText = s.denominator > 0 && s.pct !== null
    ? `${s.pct.toFixed(1)}% (${s.numerator}/${s.denominator})`
    : '—';
  const takeaway = generateOverallMatchSummary(analytics);
  const scoreText = analytics.outcome.scoreSummary || analytics.outcome.statusLabel;

  return [
    `CourtEdge Match Summary`,
    `${analytics.displayPlayerName} vs ${analytics.normalizedOpponent}`,
    `Score: ${scoreText} (${analytics.outcome.statusLabel})`,
    `Serve points won: ${serveText}`,
    `Winners & Aces: ${c.playerWinners + c.playerAces} | Unforced Errors: ${c.playerUnforcedErrors} | Double Faults: ${c.playerDoubleFaults}`,
    `AI Coach Takeaway: ${takeaway.headline}`,
    `Cue: ${takeaway.tacticalCue}`,
  ].join('\n');
}

export async function shareMatchSummary(options: {
  title: string;
  text: string;
  txtFilename?: string;
  backupJson?: string;
}): Promise<'shared' | 'cancelled' | 'fallback'> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'fallback';
  }

  try {
    if (options.backupJson && options.txtFilename && typeof File !== 'undefined') {
      const txtFile = new File([options.backupJson], options.txtFilename, { type: 'text/plain' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [txtFile] })) {
        await navigator.share({ title: options.title, text: options.text, files: [txtFile] });
        return 'shared';
      }
    }
    await navigator.share({ title: options.title, text: options.text });
    return 'shared';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') return 'cancelled';
    return 'fallback';
  }
}

export function buildMailtoHref(subject: string, body: string): string {
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
