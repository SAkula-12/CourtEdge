"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { privateDocument } from "@/lib/db";
import { useRouter } from "next/navigation";
import { useMatchStore } from "@/stores/matchStore";
import type { ApprovalRequest } from "@/stores/matchStore";
import { PointClassification } from "@/models/types";
import { Undo2, CheckCircle2, Check, X, RotateCcw, Save, Mic, MicOff, MessageSquare, PauseCircle, CloudRain, ArrowLeftRight, Send, ArrowLeft, Loader2, ShieldAlert, AlertCircle } from "lucide-react";
import { CriticalPointFlags } from "./CriticalPointFlags";
import { PressurePrompt } from "./PressurePrompt";
import { NotesPanel } from "./NotesPanel";
import { SyncIndicator } from "./SyncIndicator";
import { FlaggedPointsSummary } from "./FlaggedPointsSummary";
import { NotesLog } from "./NotesLog";
import { FinishMatchModal } from "./FinishMatchModal";
import { GuestMatchTransferUI } from "./GuestMatchTransferUI";
import { PlayByPlayTimeline } from "./PlayByPlayTimeline";
import { triggerHaptic } from "@/lib/haptics";
import { isVoiceDictationAllowed } from "@/lib/privacy";
import { useProfileStore } from "@/stores/profileStore";

function handleReportedWriteError() {
  // GameTime displays the store's save error.
}

/* ---------- Quick Tags Array (Specification 1) ---------- */

export const QUICK_TAGS = [
  '#ForehandMiss',
  '#DeepReturn',
  '#DoubleFault',
  '#NetApproach',
  '#Winner',
  '#UnforcedError',
] as const;

/* ---------- Voice-to-Text Tennis Vocabulary Helpers ---------- */

const TENNIS_VOCAB: Record<string, string> = {
  'juice': 'deuce',
  'add out': 'ad-out',
  'ad out': 'ad-out',
  'add in': 'ad-in',
  'ad in': 'ad-in',
  'four hand': 'forehand',
  'for hand': 'forehand',
  'back hand': 'backhand',
  'unforced error': 'unforced error',
  'un forced error': 'unforced error',
  'four hand slice': 'forehand slice',
  'for hand slice': 'forehand slice',
  'double fault': 'double fault',
  'brick point': 'break point',
  'set point': 'set point',
  'match point': 'match point',
  'ace': 'ace',
  'let': 'let',
  'net': 'net',
  'love': 'love',
};

function processTennisVocab(text: string): string {
  let processed = text;
  for (const [wrong, right] of Object.entries(TENNIS_VOCAB)) {
    const regex = new RegExp(`\\b${wrong}\\b`, 'gi');
    processed = processed.replace(regex, right);
  }
  return processed;
}

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionResultList {
  readonly length: number;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent extends Event {
  readonly error: string;
  readonly message?: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface SpeechRecognitionConstructor {
  new (): SpeechRecognitionInstance;
}

/* ---------- Voice Notes Input & Tag Shortcuts Component ---------- */

export function PointNoteInput() {
  const pendingPointNote = useMatchStore((s) => s.pendingPointNote);
  const setPointNote = useMatchStore((s) => s.setPointNote);
  const profile = useProfileStore((s) => s.profile);
  const voiceAllowed = isVoiceDictationAllowed(profile);

  // Specification 2: State Unification — both SpeechRecognition transcript and mobile keyboard feed into noteText
  const [interimText, setInterimText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isSupported] = useState(() => {
    if (typeof window === 'undefined') return false;
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
  });

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const isListeningRef = useRef(false);
  const interimTextRef = useRef("");

  // Web Speech API initialization
  useEffect(() => {
    if (typeof window === "undefined") return;

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const SpeechRecognitionClass =
      win.SpeechRecognition || win.webkitSpeechRecognition;

    if (SpeechRecognitionClass) {
      const rec = new SpeechRecognitionClass();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";

      rec.onresult = (event: SpeechRecognitionEvent) => {
        let finalChunk = "";
        let interimChunk = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            finalChunk += event.results[i][0].transcript + " ";
          } else {
            interimChunk += event.results[i][0].transcript;
          }
        }

        interimTextRef.current = interimChunk;
        setInterimText(interimChunk);

        if (finalChunk.trim()) {
          const processed = processTennisVocab(finalChunk.trim());
          // State Unification: SpeechRecognition transcript output feeds directly into noteText
          const prev = (useMatchStore.getState().pendingPointNote || "").trim();
          const next = prev ? `${prev} ${processed}` : processed;
          setPointNote(next);
        }
      };

      rec.onerror = (event: SpeechRecognitionErrorEvent) => {
        const errorCode = (event as SpeechRecognitionErrorEvent & { error?: string }).error;
        if (
          errorCode === "not-allowed" ||
          errorCode === "service-not-allowed" ||
          errorCode === "audio-capture" ||
          errorCode === "network" ||
          errorCode === "language-not-supported"
        ) {
          isListeningRef.current = false;
          setIsListening(false);
        }
        console.warn("Speech recognition notice:", event);
      };

      rec.onend = () => {
        if (isListeningRef.current) {
          try {
            rec.start();
          } catch {
            setIsListening(false);
            isListeningRef.current = false;
          }
        } else {
          setIsListening(false);
        }
      };

      recognitionRef.current = rec;
    }

    return () => {
      isListeningRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {}
      }
    };
  }, [setPointNote]);

  const toggleListening = () => {
    triggerHaptic(40);
    const rec = recognitionRef.current;
    if (!rec) return;

    if (isListening) {
      isListeningRef.current = false;
      if (interimTextRef.current.trim()) {
        const processed = processTennisVocab(interimTextRef.current.trim());
        const prev = (useMatchStore.getState().pendingPointNote || "").trim();
        const next = prev ? `${prev} ${processed}` : processed;
        setPointNote(next);
        setInterimText("");
        interimTextRef.current = "";
      }
      try {
        rec.stop();
      } catch {}
      setIsListening(false);
    } else {
      isListeningRef.current = true;
      try {
        rec.start();
        setIsListening(true);
      } catch (err) {
        console.error("Failed to start speech recognition:", err);
        setIsListening(false);
        isListeningRef.current = false;
      }
    }
  };

  // Specification 1: Append tag text to note state with leading space if note is not empty
  const handleTagClick = (tag: string) => {
    triggerHaptic(40);
    const prev = (useMatchStore.getState().pendingPointNote || "").trim();
    const next = prev ? `${prev} ${tag}` : tag;
    setPointNote(next);
  };

  // Specification 2: Standard mobile keyboard onChange feeds into exact same state (noteText)
  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setPointNote(val);
  };

  const handleBlur = () => {
    const current = useMatchStore.getState().pendingPointNote || "";
    if (current.length > 0 && current.trim() === "") {
      setPointNote("");
    }
  };

  // Specification 2: Focus Protection — Tapping textarea explicitly does NOT stop/abort recognition
  const handleFocus = () => {
    // Microphone continues to listen in the background while typing
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--ce-text-muted)]">
        <span className="flex items-center gap-1.5">
          <MessageSquare size={13} className="text-[var(--ce-text-muted)]" />
          Point Note
        </span>
        {isListening && (
          <span className="flex items-center gap-1.5 text-[var(--ce-danger)] font-medium normal-case  text-[11px]">
            <span className="w-1.5 h-1.5 bg-[var(--ce-surface-raised)] rounded-full" />
            Mic listening…
          </span>
        )}
      </div>

      {/* Specification 1: Horizontally scrolling row of touch-friendly pill buttons */}
      <div className="flex overflow-x-auto whitespace-nowrap gap-2 pb-2 scrollbar-hide">
        {QUICK_TAGS.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => handleTagClick(tag)}
            className="min-h-11 px-3 rounded-full text-xs font-medium bg-[var(--ce-surface-raised)] hover:bg-[var(--ce-surface-raised)] text-[var(--ce-text)] border border-[var(--ce-border)] hover:border-[var(--ce-border)] transition-all shrink-0"
          >
            {tag}
          </button>
        ))}
      </div>

      {/* Specification 2: Unified Note Textarea with Focus Protection */}
      <div className="relative">
        <textarea
          aria-label="Point note"
          maxLength={4000}
          value={pendingPointNote}
          onChange={handleTextChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholder="Add point note or tap quick tags above…"
          rows={2}
          className="w-full bg-[var(--ce-surface)] border border-[var(--ce-border)] rounded-md px-3.5 py-2.5 pr-14 text-sm text-[var(--ce-text)] placeholder:text-[var(--ce-text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--ce-focus)] focus:border-[var(--ce-border)] transition-all resize-none "
        />

        {isSupported && voiceAllowed && (
          <button
            type="button"
            onClick={toggleListening}
            aria-label={isListening ? "Stop voice dictation" : "Start voice dictation (uses browser speech service)"}
            className={`absolute right-1 top-1 grid size-11 place-items-center rounded-lg transition-all ${
              isListening
                ? "text-[var(--ce-danger)] bg-[var(--ce-surface-raised)] border border-[var(--ce-border)]   "
                : "text-[var(--ce-text-muted)] hover:text-[var(--ce-text-muted)] hover:bg-[var(--ce-surface-raised)]"
            }`}
            title={isListening ? "Stop listening" : "Start voice dictation (uses browser speech service)"}
          >
            {isListening ? <MicOff size={16} /> : <Mic size={16} />}
          </button>
        )}
      </div>
      {isSupported && (
        <p className="text-[11px] text-[var(--ce-text-muted)]">
          {voiceAllowed
            ? "Voice dictation uses your browser speech service when enabled."
            : "Voice dictation requires a profile with an adult age."}
        </p>
      )}

      {isListening && (
        <div className="flex items-center justify-between text-[11px] text-[var(--ce-text-muted)]">
          <span className="flex items-center gap-1.5 text-[var(--ce-danger)]">
            <span className="w-1.5 h-1.5 bg-[var(--ce-surface-raised)] rounded-full " />
            Listening… {interimText && <span className="text-[var(--ce-text-muted)] italic font-mono">&quot;{interimText}&quot;</span>}
          </span>
          <span className="text-[10px] text-[var(--ce-text-muted)]">Tap mic to stop</span>
        </div>
      )}
    </div>
  );
}

/* ---------- Unified classification options (same for both players) ---------- */

const CLASSIFICATIONS = [
  { value: PointClassification.ACE,            label: "Ace" },
  { value: PointClassification.WINNER,         label: "Winner" },
  { value: PointClassification.FORCED_ERROR,   label: "Forced Error" },
  { value: PointClassification.UNFORCED_ERROR, label: "Unforced Error" },
];


/* ---------- Shot types for the Winner follow-up ---------- */

const SHOT_TYPES = [
  { value: "FOREHAND",        label: "Forehand" },
  { value: "BACKHAND",        label: "Backhand" },
  { value: "FOREHAND_SLICE",  label: "Forehand Slice" },
  { value: "BACKHAND_SLICE",  label: "Backhand Slice" },
  { value: "FOREHAND_VOLLEY", label: "Forehand Volley" },
  { value: "BACKHAND_VOLLEY", label: "Backhand Volley" },
  { value: "OVERHEAD",        label: "Overhead" },
  { value: "DROP_SHOT",       label: "Drop Shot" },
  { value: "LOB",             label: "Lob" },
];

/* ---------- Score Display ---------- */

export function ScoreDisplay() {
  const score = useMatchStore((s) => s.score);
  const setup = useMatchStore((s) => s.setup);
  const getPointLabel = useMatchStore((s) => s.getPointLabel);

  const playerLabel = setup?.playerName || "Player";
  const opponentLabel = setup?.opponentName || "Opponent";

  return (
    <div className="ce-scoreboard">
      <table>
        <caption className="sr-only">Current match score</caption>
        <thead>
          <tr><th scope="col">Player</th><th scope="col">Sets</th><th scope="col">Games</th><th scope="col">Points</th></tr>
        </thead>
        <tbody>
          {([
            ["PLAYER", playerLabel, score.playerSets, score.playerGames],
            ["OPPONENT", opponentLabel, score.opponentSets, score.opponentGames],
          ] as const).map(([side, name, sets, games]) => (
            <tr key={side}>
              <th scope="row">
                <span className="ce-score-name" title={name}>{name}</span>
                <span className="ce-serve" aria-hidden={score.currentServer !== side}>
                  {score.currentServer === side && <><span /> Serving</>}
                </span>
              </th>
              <td>{sets}</td>
              <td>{games}</td>
              <td className="ce-score-points">{getPointLabel(side)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Change Ends Banner ---------- */

function ChangeEndsBanner() {
  const showChangeEnds = useMatchStore((s) => s.showChangeEnds);
  const changeEndsReason = useMatchStore((s) => s.changeEndsReason);
  const dismissChangeEnds = useMatchStore((s) => s.dismissChangeEnds);

  if (!showChangeEnds) return null;

  return (
    <div className="relative mt-3 flex items-center gap-3 p-3.5 rounded-md    border border-[var(--ce-border)]    duration-300">
      <div className="shrink-0 flex items-center justify-center w-10 h-10 rounded-full bg-[var(--ce-surface-raised)]">
        <RotateCcw size={18} className="text-[var(--ce-warning)] animate-spin" style={{ animationDuration: '3s' }} />
      </div>
      <div className="flex-1">
        <div className="text-sm font-bold text-[var(--ce-warning)] uppercase tracking-wider">Change Ends</div>
        <div className="text-xs text-[var(--ce-warning)] mt-0.5">
          {changeEndsReason || "Players switch sides of the court"}
        </div>
      </div>
      <button
        onClick={dismissChangeEnds}
        className="shrink-0 p-1.5 rounded-lg hover:bg-[var(--ce-surface-raised)] text-[var(--ce-warning)] transition-colors"
        title="Dismiss"
      >
        <X size={16} />
      </button>
    </div>
  );
}

/* ---------- Manual Switch Server Button ---------- */

function ManualSwitchButton() {
  const switchServer = useMatchStore((s) => s.switchServer);
  const score = useMatchStore((s) => s.score);
  const setup = useMatchStore((s) => s.setup);

  const serverName = score.currentServer === "PLAYER"
    ? (setup?.playerName || "You")
    : (setup?.opponentName || "Opponent");

  return (
    <button
      onClick={() => { triggerHaptic(40); switchServer(); }}
      className="mt-3 min-h-11 w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-[var(--ce-surface)] border border-[var(--ce-border)] hover:border-[var(--ce-border)] text-[var(--ce-text-muted)] hover:text-[var(--ce-text)] text-xs font-semibold transition-all  "
      title="Manually switch who is serving"
    >
      <ArrowLeftRight size={14} className="text-[var(--ce-warning)]" />
      <span>Switch Server</span>
      <span className="text-[var(--ce-text-muted)] font-normal">({serverName} serving)</span>
    </button>
  );
}


/* ---------- Court Side Indicator ---------- */

export function CourtSideIndicator() {
  const courtSide = useMatchStore((s) => s.courtSide);
  const score = useMatchStore((s) => s.score);
  const setup = useMatchStore((s) => s.setup);

  // Only show during tiebreaks or when it might be useful
  if (!score.isTiebreak && !score.isMatchTiebreak) return null;

  const serverName = score.currentServer === 'PLAYER'
    ? (setup?.playerName || 'Player')
    : (setup?.opponentName || 'Opponent');

  return (
    <div className="flex items-center gap-2 text-xs mt-2">
      <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border bg-[var(--ce-surface-raised)] border-[var(--ce-border)] text-[var(--ce-text)]">
        <span className="font-semibold uppercase tracking-wider">{courtSide}</span>
        <span className="text-[var(--ce-text-muted)]">Court</span>
      </div>
      <span className="text-[var(--ce-text-muted)]">•</span>
      <span className="text-[var(--ce-text-muted)]">
        {serverName} serving
      </span>
    </div>
  );
}

/* ---------- Tiebreak / Match Tiebreak Badge ---------- */

export function TiebreakBadge() {
  const score = useMatchStore((s) => s.score);
  const target = score.tiebreakTargetPoints || (score.isMatchTiebreak ? 10 : 7);

  if (score.isMatchTiebreak) {
    return (
      <span className="text-xs font-bold uppercase tracking-wider text-[var(--ce-danger)] bg-[var(--ce-surface-raised)] px-3 py-1 rounded-full border border-[var(--ce-border)] ">
        Match Tiebreak — First to {target}
      </span>
    );
  }

  if (score.isTiebreak) {
    return (
      <span className="text-xs font-bold uppercase tracking-wider text-[var(--ce-warning)] bg-[var(--ce-surface-raised)] px-3 py-1 rounded-full border border-[var(--ce-border)]">
        Tiebreak — First to {target}
      </span>
    );
  }

  return null;
}

/* ---------- Interactive Decision Modals for Tiebreaks ---------- */

function ScoringDialog({
  titleId, onDismiss, children,
}: { titleId: string; onDismiss?: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
      else document.querySelector<HTMLElement>(".ce-courtside h1")?.focus();
    };
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    const cancel = (event: Event) => {
      event.preventDefault();
      onDismiss?.();
    };
    dialog?.addEventListener("cancel", cancel);
    return () => dialog?.removeEventListener("cancel", cancel);
  }, [onDismiss]);

  return (
    <dialog ref={ref} className="ce-dialog" aria-labelledby={titleId}>
      {children}
    </dialog>
  );
}

function clampTiebreakPoints(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(10000, Math.max(1, Math.trunc(value)));
}

function DecisionModal() {
  const pendingDecision = useMatchStore((s) => s.pendingDecision);
  const score = useMatchStore((s) => s.score);
  const writeError = useMatchStore((s) => s.writeError);
  const resolveSetTiebreakDecision = useMatchStore((s) => s.resolveSetTiebreakDecision);
  const resolveMatchTiebreakDecision = useMatchStore((s) => s.resolveMatchTiebreakDecision);

  const [step, setStep] = useState<'CHOICE' | 'POINTS'>('CHOICE');
  const [customPoints, setCustomPoints] = useState<number>(
    pendingDecision === 'MATCH_TIEBREAK' ? 10 : 7,
  );

  if (!pendingDecision) return null;

  if (pendingDecision === 'SET_TIEBREAK') {
    return (
      <ScoringDialog titleId="tiebreak-title">
          <h2 id="tiebreak-title">Set Tiebreak Decision</h2>
          <p className="text-[var(--ce-text-muted)] text-sm mb-6">
            Games are tied at <span className="text-[var(--ce-warning)] font-bold">{score.playerGames}–{score.opponentGames}</span>. Play a tiebreak or continue (Win by 2)?
          </p>

          {step === 'CHOICE' ? (
            <div className="space-y-3">
              <button
                onClick={() => {
                  triggerHaptic(50);
                  setCustomPoints(7);
                  setStep('POINTS');
                }}
                className="ce-secondary ce-action w-full"
              >
                Play Tiebreak
              </button>
              <button
                onClick={() => {
                  triggerHaptic(40);
                  resolveSetTiebreakDecision(false).catch(handleReportedWriteError);
                }}
                className="ce-secondary ce-action w-full"
              >
                Continue (Win by 2)
              </button>
            </div>
          ) : (
            <div className="space-y-4 text-left   duration-200">
              <label htmlFor="tiebreak-points" className="block text-sm font-medium ce-muted">
                Play to how many points?
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="tiebreak-points"
                  type="number"
                  min={1}
                  max={10000}
                  value={customPoints}
                  onChange={(e) => setCustomPoints(clampTiebreakPoints(parseInt(e.target.value, 10), 7))}
                  className="ce-field text-center tabular-nums"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStep('CHOICE')}
                  className="ce-secondary ce-action flex-1"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(60);
                    resolveSetTiebreakDecision(true, clampTiebreakPoints(customPoints, 7)).catch(handleReportedWriteError);
                  }}
                  className="ce-primary ce-action flex-[2]"
                >
                  Start Tiebreak ({customPoints} pts)
                </button>
              </div>
            </div>
          )}
          {writeError && <p role="alert" className="text-[var(--ce-danger)]">{writeError}</p>}
      </ScoringDialog>
    );
  }

  if (pendingDecision === 'MATCH_TIEBREAK') {
    return (
      <ScoringDialog titleId="tiebreak-title">
          <h2 id="tiebreak-title">Final Set Decision</h2>
          <p className="text-[var(--ce-text-muted)] text-sm mb-6">
            Sets are tied at <span className="text-[var(--ce-danger)] font-bold">{score.playerSets}–{score.opponentSets}</span>. Play a full set or a Match Tiebreak?
          </p>

          {step === 'CHOICE' ? (
            <div className="space-y-3">
              <button
                onClick={() => {
                  triggerHaptic(50);
                  setCustomPoints(10);
                  setStep('POINTS');
                }}
                className="ce-secondary ce-action w-full"
              >
                Match Tiebreak
              </button>
              <button
                onClick={() => {
                  triggerHaptic(40);
                  resolveMatchTiebreakDecision(false).catch(handleReportedWriteError);
                }}
                className="ce-secondary ce-action w-full"
              >
                Play Full Set
              </button>
            </div>
          ) : (
            <div className="space-y-4 text-left   duration-200">
              <label htmlFor="tiebreak-points" className="block text-sm font-medium ce-muted">
                Play to how many points?
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="tiebreak-points"
                  type="number"
                  min={1}
                  max={10000}
                  value={customPoints}
                  onChange={(e) => setCustomPoints(clampTiebreakPoints(parseInt(e.target.value, 10), 10))}
                  className="ce-field text-center tabular-nums"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStep('CHOICE')}
                  className="ce-secondary ce-action flex-1"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(60);
                    resolveMatchTiebreakDecision(true, clampTiebreakPoints(customPoints, 10)).catch(handleReportedWriteError);
                  }}
                  className="ce-primary ce-action flex-[2]"
                >
                  Start Tiebreak ({customPoints} pts)
                </button>
              </div>
            </div>
          )}
          {writeError && <p role="alert" className="text-[var(--ce-danger)]">{writeError}</p>}
      </ScoringDialog>
    );
  }

  return null;
}

/* ---------- No-Ad Deuce Indicator ---------- */

function NoAdIndicator() {
  const score = useMatchStore((s) => s.score);
  const setup = useMatchStore((s) => s.setup);

  if (setup?.scoringFormat !== 'no-ad') return null;
  if (score.isTiebreak || score.isMatchTiebreak) return null;

  // Only show when at deuce (both >= 3 and equal)
  if (score.playerPoints >= 3 && score.opponentPoints >= 3 && score.playerPoints === score.opponentPoints) {
    return (
      <div className="mt-2 flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg bg-[var(--ce-surface-raised)] border border-[var(--ce-border)]">
        <span className="text-xs font-bold text-[var(--ce-danger)] uppercase tracking-wider">Deciding Point</span>
        <span className="text-xs text-[var(--ce-danger)]">• No-Ad</span>
      </div>
    );
  }

  return null;
}

/* ---------- Match Completion Modal ---------- */

function MatchCompletionModal({
  isOpen,
  onClose,
  onSave,
  playerName,
  opponentName,
  playerSets,
  opponentSets,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
  playerName: string;
  opponentName: string;
  playerSets: number;
  opponentSets: number;
}) {
  const [showTransferUI, setShowTransferUI] = useState(false);

  if (!isOpen) return null;

  const winner = playerSets > opponentSets ? playerName : opponentName;

  const handleCloseModal = () => {
    setShowTransferUI(false);
    onClose();
  };

  return (
    <ScoringDialog titleId="match-complete-title" onDismiss={handleCloseModal}>
      <h2 id="match-complete-title">{showTransferUI ? "Match transfer" : "Match complete"}</h2>
        {showTransferUI ? (
          <div className="mt-4">
            <button
              onClick={() => { triggerHaptic(); setShowTransferUI(false); }}
              className="mb-4 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[var(--ce-surface-raised)] hover:bg-[var(--ce-surface-raised)] text-[var(--ce-text-muted)] text-xs font-semibold border border-[var(--ce-border)] hover:text-[var(--ce-text)] transition-all"
            >
              <ArrowLeft size={14} />
              Back to Match Summary
            </button>
            <GuestMatchTransferUI />
          </div>
        ) : (
          <div>
            <p className="text-[var(--ce-text-muted)] text-sm mb-6">
              <span className="text-[var(--ce-text)] font-semibold">{winner}</span> wins the match{" "}
              <span className="text-[var(--ce-success)] font-bold">{playerSets} – {opponentSets}</span>
            </p>

            {/* Saved confirmation */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--ce-surface-raised)] border border-[var(--ce-border)] text-[var(--ce-success)] text-xs font-semibold mb-6">
              <Check size={13} className="shrink-0" />
              <span>All match data has been saved</span>
            </div>

            {/* Actions */}
            <div className="space-y-3">
              <button
                onClick={() => { triggerHaptic(60); onSave(); }}
                className="w-full flex items-center justify-center gap-2.5 py-3.5 rounded-md bg-[var(--ce-surface-raised)] hover:bg-[var(--ce-surface-raised)] text-[var(--ce-text)] font-bold text-base    transition-all"
              >
                <Save size={18} />
                Done
              </button>

              <button
                onClick={() => { triggerHaptic(); handleCloseModal(); }}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-md bg-[var(--ce-surface-raised)] hover:bg-[var(--ce-surface-raised)] text-[var(--ce-text-muted)] text-sm font-medium border border-[var(--ce-border)] hover:border-[var(--ce-border)] hover:text-[var(--ce-text)] transition-all"
              >
                <Undo2 size={14} />
                Return to Match
              </button>

              <button
                onClick={() => { triggerHaptic(); setShowTransferUI(true); }}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-md bg-[var(--ce-surface-raised)] hover:bg-[var(--ce-surface-raised)] text-[var(--ce-text-muted)] text-sm font-semibold border border-[var(--ce-border)] hover:border-[var(--ce-border)] transition-all"
              >
                <Send size={15} />
                Match Transfer Availability
              </button>
            </div>
          </div>
        )}
    </ScoringDialog>
  );
}

/* ---------- Main Scoring Interface ---------- */

export function ScoringInterface({ role = 'PRIMARY' }: { role?: 'PRIMARY' | 'CO_SCORER' | 'OBSERVER' }) {
  const { phase, setup, pendingPointWinner, score, canUndo, matchId } = useMatchStore();
  const [localSessionId] = useState(() =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : 'courtedge-local-session',
  );
  const selectPointWinner = useMatchStore((s) => s.selectPointWinner);
  const selectClassification = useMatchStore((s) => s.selectClassification);
  const confirmShotType = useMatchStore((s) => s.confirmShotType);
  const cancelPointDetail = useMatchStore((s) => s.cancelPointDetail);
  const undoLastPoint = useMatchStore((s) => s.undoLastPoint);
  const finishMatch = useMatchStore((s) => s.finishMatch);
  const resetMatch = useMatchStore((s) => s.resetMatch);
  const setRole = useMatchStore((s) => s.setRole);

  const pendingApprovalRequest = useMatchStore((s) => s.pendingApprovalRequest);
  const setPendingApprovalRequest = useMatchStore((s) => s.setPendingApprovalRequest);
  const waitingForApproval = useMatchStore((s) => s.waitingForApproval);
  const setWaitingForApproval = useMatchStore((s) => s.setWaitingForApproval);

  useEffect(() => {
    setRole(role);
  }, [role, setRole]);

  const previousPhase = useRef(phase);
  useEffect(() => {
    if (previousPhase.current !== phase && document.activeElement === document.body && !document.querySelector("dialog[open]")) {
      document.querySelector<HTMLElement>("[data-score-prompt]")?.focus({ preventScroll: true });
    }
    previousPhase.current = phase;
  }, [phase]);

  const [isFinishModalOpen, setIsFinishModalOpen] = useState(false);
  const [showCompletionModal, setShowCompletionModal] = useState(false);
  const [showSuspendMenu, setShowSuspendMenu] = useState(false);
  const [coScorerConfirmModal, setCoScorerConfirmModal] = useState<{
    type: 'END_MATCH' | 'SUSPEND_MATCH';
    title: string;
    message: string;
  } | null>(null);
  const [denialNotice, setDenialNotice] = useState<string | null>(null);

  const suspendMatch = useMatchStore((s) => s.suspendMatch);
  const router = useRouter();

  const playerLabel = setup?.playerName || "Player";
  const opponentLabel = setup?.opponentName || "Opponent";

  /* ---- Suspend Match handler ---- */
  const handleSuspend = useCallback(async () => {
    triggerHaptic(60);
    setShowSuspendMenu(false);
    try {
      await suspendMatch();
      if (privateDocument) window.location.reload();
      else router.push('/gametime');
    } catch {
      handleReportedWriteError();
    }
  }, [suspendMatch, router]);

  /* ---- Guardrail Approval Flow Handlers ---- */
  const sendApprovalRequest = useCallback((type: 'END_MATCH' | 'SUSPEND_MATCH') => {
    if (privateDocument || !matchId) return;
    const req: ApprovalRequest = {
      id: crypto.randomUUID(),
      type,
      status: 'PENDING',
      requestedBy: 'Co-Scorer',
      requestedAt: new Date().toISOString(),
    };
    setWaitingForApproval(req);
    setCoScorerConfirmModal(null);

    const bc = new BroadcastChannel(`courtedge-live-score-${matchId}`);
    bc.postMessage({ type: 'APPROVAL_REQUEST', sessionId: localSessionId, request: req });
    bc.close();
  }, [matchId, setWaitingForApproval, localSessionId]);

  const cancelApprovalRequest = useCallback(() => {
    if (privateDocument || !matchId || !waitingForApproval) return;
    const bc = new BroadcastChannel(`courtedge-live-score-${matchId}`);
    bc.postMessage({ type: 'APPROVAL_CANCEL', requestId: waitingForApproval.id });
    bc.close();
    setWaitingForApproval(null);
  }, [matchId, waitingForApproval, setWaitingForApproval]);

  const handleApprove = useCallback(async () => {
    if (privateDocument || !matchId || !pendingApprovalRequest) return;
    const req = pendingApprovalRequest;
    const bc = new BroadcastChannel(`courtedge-live-score-${matchId}`);
    bc.postMessage({
      type: 'APPROVAL_RESPONSE',
      sessionId: localSessionId,
      requestId: req.id,
      status: 'APPROVED',
      actionType: req.type,
    });
    bc.close();
    setPendingApprovalRequest(null);

    if (req.type === 'END_MATCH') {
      await finishMatch('COMPLETED');
    } else if (req.type === 'SUSPEND_MATCH') {
      await suspendMatch();
      if (privateDocument) window.location.reload();
      else router.push('/gametime');
    }
  }, [matchId, pendingApprovalRequest, setPendingApprovalRequest, finishMatch, suspendMatch, router, localSessionId]);

  const handleDeny = useCallback(() => {
    if (privateDocument || !matchId || !pendingApprovalRequest) return;
    const req = pendingApprovalRequest;
    const bc = new BroadcastChannel(`courtedge-live-score-${matchId}`);
    bc.postMessage({
      type: 'APPROVAL_RESPONSE',
      sessionId: localSessionId,
      requestId: req.id,
      status: 'DENIED',
      actionType: req.type,
    });
    bc.close();
    setPendingApprovalRequest(null);
  }, [matchId, pendingApprovalRequest, setPendingApprovalRequest, localSessionId]);

  const handleGameDoneClick = useCallback(() => {
    if (role === 'CO_SCORER') {
      setCoScorerConfirmModal({
        type: 'END_MATCH',
        title: 'Request to End Match?',
        message: 'As a Co-Scorer, ending the match requires approval from the Primary Recorder. Would you like to send this request?',
      });
    } else {
      setIsFinishModalOpen(true);
    }
  }, [role]);

  const handleSuspendClick = useCallback(() => {
    setShowSuspendMenu(false);
    if (role === 'CO_SCORER') {
      setCoScorerConfirmModal({
        type: 'SUSPEND_MATCH',
        title: 'Request to Suspend Match?',
        message: 'As a Co-Scorer, suspending the match requires approval from the Primary Recorder. Would you like to send this request?',
      });
    } else {
      handleSuspend();
    }
  }, [role, handleSuspend]);

  /* ---- Screen Wake Lock (Specification 1) ---- */
  useEffect(() => {
    let wakeLock: WakeLockSentinel | null = null;
    let isMounted = true;

    const requestWakeLock = async () => {
      try {
        if ('wakeLock' in navigator && isMounted && document.visibilityState === 'visible') {
          wakeLock = await navigator.wakeLock.request('screen');
          wakeLock.addEventListener('release', () => {
            // Wake lock was released (e.g., tab switch or screen off)
          });
        }
      } catch (err: unknown) {
        // Ignore expected NotAllowedError (e.g., page hidden or unfocused)
        if (!(err instanceof DOMException && err.name === 'NotAllowedError')) {
          console.warn('Wake Lock request failed:', err);
        }
      }
    };

    // Request on mount
    requestWakeLock();

    // Re-request when the page becomes visible again
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isMounted) {
        requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isMounted = false;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (wakeLock) {
        wakeLock.release().catch(() => {});
        wakeLock = null;
      }
    };
  }, []);



  /* ---- Match finished ---- */
  if (phase === "FINISHED") {
    return (
      <div className="ce-page ce-courtside">
        {/* Match Completion Modal */}
        <MatchCompletionModal
          isOpen={showCompletionModal}
          onClose={() => setShowCompletionModal(false)}
          onSave={() => {
            setShowCompletionModal(false);
            resetMatch();
            // Future: navigate to /recap/:matchId
          }}
          playerName={playerLabel}
          opponentName={opponentLabel}
          playerSets={score.playerSets}
          opponentSets={score.opponentSets}
        />



        {/* Saved confirmation badge */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--ce-surface-raised)] border border-[var(--ce-border)] text-[var(--ce-success)] text-xs font-semibold mb-4">
          <Check size={14} className="shrink-0" />
          <span>Match saved on this device</span>
        </div>

        <h1 className="ce-title mb-2" tabIndex={-1}>Match complete</h1>
        <p className="text-[var(--ce-text-muted)] mb-8">
          <span className="text-[var(--ce-text)] font-semibold">
            {score.playerSets > score.opponentSets ? playerLabel : opponentLabel}
          </span> wins!{" "}
          {score.playerSets} – {score.opponentSets}
        </p>
        <ScoreDisplay />

        {/* Breakdown of flagged points (Critical, Important, Review) */}
        <FlaggedPointsSummary matchId={matchId} />

        {/* Dedicated Notes Log (Match Notes & Point Notes) */}
        <NotesLog matchId={matchId} />

        {/* Primary Actions */}
        {role !== 'OBSERVER' && (
          <div className="mt-8 flex flex-col gap-3 max-w-xs mx-auto">
            {/* Full-width Finish Match & Save — opens the completion modal */}
            <button
              onClick={() => { triggerHaptic(60); setShowCompletionModal(true); }}
              className="w-full flex items-center justify-center gap-2.5 py-4 px-6 rounded-md bg-[var(--ce-surface-raised)] hover:bg-[var(--ce-surface-raised)] text-[var(--ce-text)] font-bold text-base    transition-all"
            >
              <CheckCircle2 size={20} />
              Finish Match & Save
            </button>

            {canUndo && (
              <button
                onClick={() => { triggerHaptic(); undoLastPoint().catch(handleReportedWriteError); }}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-md bg-[var(--ce-surface-raised)] text-[var(--ce-text-muted)] text-sm font-medium hover:bg-[var(--ce-surface-raised)] hover:text-[var(--ce-text)] transition-all border border-[var(--ce-border)]"
              >
                <Undo2 size={14} />
                Undo Last Point
              </button>
            )}
          </div>
        )}

        {/* Match notes panel */}
        <div className="mt-6">
          <NotesPanel />
        </div>

        {/* Sync status */}
        <div className="mt-6 flex justify-center">
          <SyncIndicator />
        </div>
      </div>
    );
  }

  /* ---- Live scoring ---- */
  return (
    <div className="ce-page ce-courtside">
      <div className="sr-only" role="status" aria-live="polite">
        {score.isDeuce
          ? `Deuce. ${score.advantage ? `${score.advantage === "PLAYER" ? playerLabel : opponentLabel} has advantage` : ""}`
          : `${playerLabel}: ${score.isTiebreak ? score.playerPoints : ["0", "15", "30", "40"][Math.min(score.playerPoints, 3)]}. ${opponentLabel}: ${score.isTiebreak ? score.opponentPoints : ["0", "15", "30", "40"][Math.min(score.opponentPoints, 3)]}.`}
        {` ${score.currentServer === "PLAYER" ? playerLabel : opponentLabel} is serving.`}
      </div>
      {/* Dynamic decision modal for tiebreak prompts */}
      <DecisionModal />

      {/* Finish match options modal */}
      <FinishMatchModal
        isOpen={isFinishModalOpen}
        onClose={() => setIsFinishModalOpen(false)}
        playerName={playerLabel}
        opponentName={opponentLabel}
        onSelectOption={(reason) => {
          setIsFinishModalOpen(false);
          finishMatch(reason).catch(handleReportedWriteError);
        }}
      />

      <header className="ce-scoring-header">
        <h1 className="ce-title" tabIndex={-1}>Live scoring</h1>
        <div className="ce-scoring-tools">

          {role !== 'OBSERVER' && (
            <>
              {/* Suspend Match dropdown */}
              <div className="relative">
                <button
                  onClick={() => { triggerHaptic(); setShowSuspendMenu(!showSuspendMenu); }}
                  className="ce-scoring-tool"
                  aria-expanded={showSuspendMenu} aria-label="Suspend match" title="Suspend match"
                >
                  <PauseCircle size={13} />
                  <span className="hidden sm:inline">Suspend</span>
                </button>
                {showSuspendMenu && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowSuspendMenu(false)} />
                    <div className="absolute right-0 top-full mt-1 z-50 w-56 bg-[var(--ce-surface-raised)] border border-[var(--ce-border)] rounded-md   overflow-hidden    duration-200">
                      <button
                        onClick={handleSuspendClick}
                        className="w-full flex items-center gap-3 px-4 py-3 text-sm text-[var(--ce-warning)] hover:bg-[var(--ce-surface-raised)] transition-colors text-left"
                      >
                        <CloudRain size={16} className="shrink-0 text-[var(--ce-warning)]" />
                        <div>
                          <div className="font-semibold">Suspend Match</div>
                          <div className="text-[11px] text-[var(--ce-text-muted)] mt-0.5">Rain delay, break, or pause — resume later</div>
                        </div>
                      </button>
                    </div>
                  </>
                )}
              </div>

              <button
                onClick={() => { triggerHaptic(); handleGameDoneClick(); }}
                className="ce-scoring-tool"
                title="Finish match options"
              >
                <CheckCircle2 size={13} />
                <span>Finish</span>
              </button>
            </>
          )}
          <SyncIndicator />
        </div>
      </header>

      {/* Denial Notification Toast */}
      {denialNotice && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-md w-[92%] p-4 rounded-md bg-[var(--ce-surface)] border border-[var(--ce-border)]   text-[var(--ce-danger)] flex items-start gap-3    duration-300">
          <div className="w-8 h-8 rounded-md bg-[var(--ce-surface-raised)] border border-[var(--ce-border)] flex items-center justify-center shrink-0 text-[var(--ce-danger)] mt-0.5">
            <AlertCircle size={18} />
          </div>
          <div className="flex-1 text-xs">
            <div className="font-bold text-[var(--ce-text)] text-sm mb-0.5">Request Rejected</div>
            <div className="text-[var(--ce-danger)] leading-relaxed">{denialNotice}</div>
          </div>
          <button
            onClick={() => setDenialNotice(null)}
            className="p-1 rounded-lg text-[var(--ce-danger)] hover:text-[var(--ce-text)] hover:bg-[var(--ce-surface)] transition-colors"
            title="Close notification"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Co-Scorer Confirmation Modal (Are you sure prompt) */}
      {coScorerConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ce-scrim    duration-200">
          <div className="w-full max-w-sm bg-[var(--ce-surface)] border border-[var(--ce-border)] rounded-md p-6 text-center     duration-200">
            <div className="mx-auto w-14 h-14 rounded-md bg-[var(--ce-surface-raised)] border border-[var(--ce-border)] flex items-center justify-center text-[var(--ce-warning)] mb-4  ">
              <ShieldAlert size={28} />
            </div>
            <div className="inline-block px-2.5 py-0.5 rounded-full bg-[var(--ce-surface-raised)] text-[var(--ce-warning)] border border-[var(--ce-border)] text-[10px] font-bold uppercase tracking-wider mb-2">
              Co-Scorer Confirmation
            </div>
            <h3 className="text-lg font-bold text-[var(--ce-text)] mb-2">{coScorerConfirmModal.title}</h3>
            <p className="text-xs text-[var(--ce-text-muted)] leading-relaxed mb-6">
              {coScorerConfirmModal.message}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => { triggerHaptic(30); setCoScorerConfirmModal(null); }}
                className="py-3 px-4 rounded-md bg-[var(--ce-surface-raised)] hover:bg-[var(--ce-surface-raised)] text-[var(--ce-text-muted)] text-xs font-semibold border border-[var(--ce-border)]  transition-all"
              >
                Cancel
              </button>
              <button
                onClick={() => { triggerHaptic(60); sendApprovalRequest(coScorerConfirmModal.type); }}
                className="py-3 px-4 rounded-md bg-[var(--ce-surface-raised)] hover:bg-[var(--ce-surface-raised)] text-[var(--ce-text)] text-xs font-bold    transition-all"
              >
                Yes, Request
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Co-Scorer Waiting for Primary Approval Spinner Overlay */}
      {waitingForApproval && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ce-scrim    duration-200">
          <div className="w-full max-w-sm bg-[var(--ce-surface)] border border-[var(--ce-border)] rounded-md p-6 text-center     duration-200">
            <div className="relative mx-auto w-16 h-16 rounded-md bg-[var(--ce-surface-raised)] border border-[var(--ce-border)] flex items-center justify-center text-[var(--ce-text-muted)] mb-4">
              <Loader2 size={32} className="animate-spin text-[var(--ce-text-muted)]" />
            </div>
            <div className="inline-block px-2.5 py-0.5 rounded-full bg-[var(--ce-surface-raised)] text-[var(--ce-text-muted)] border border-[var(--ce-border)] text-[10px] font-bold uppercase tracking-wider mb-2">
              Awaiting Approval
            </div>
            <h3 className="text-lg font-bold text-[var(--ce-text)] mb-2">Request Submitted</h3>
            <p className="text-xs text-[var(--ce-text-muted)] leading-relaxed mb-6">
              Waiting for Primary Recorder to approve request to{" "}
              <span className="font-semibold text-[var(--ce-text-muted)]">
                {waitingForApproval.type === 'END_MATCH' ? 'End the Match' : 'Suspend the Match'}
              </span>
              ...
            </p>
            <button
              onClick={() => { triggerHaptic(40); cancelApprovalRequest(); }}
              className="w-full py-2.5 px-4 rounded-md bg-[var(--ce-surface-raised)] hover:bg-[var(--ce-surface-raised)] text-[var(--ce-text-muted)] text-xs font-semibold border border-[var(--ce-border)]  transition-all"
            >
              Cancel Request
            </button>
          </div>
        </div>
      )}

      {/* Primary Recorder Guardrail Approval Modal */}
      {pendingApprovalRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ce-scrim    duration-200">
          <div className="w-full max-w-md bg-[var(--ce-surface)] border border-[var(--ce-border)] rounded-md p-6 text-center     duration-200">
            <div className="mx-auto w-16 h-16 rounded-md bg-[var(--ce-surface-raised)] border border-[var(--ce-border)] flex items-center justify-center text-[var(--ce-warning)] mb-4 ">
              <ShieldAlert size={32} />
            </div>
            <div className="inline-block px-2.5 py-0.5 rounded-full bg-[var(--ce-surface-raised)] text-[var(--ce-warning)] border border-[var(--ce-border)] text-[10px] font-bold uppercase tracking-wider mb-2">
              Co-Scorer Guardrail
            </div>
            <h3 className="text-lg font-bold text-[var(--ce-text)] mb-2">Action Approval Required</h3>
            <p className="text-sm text-[var(--ce-text-muted)] leading-relaxed mb-6">
              A Co-Scorer has requested to{" "}
              <span className="font-bold text-[var(--ce-warning)]">
                {pendingApprovalRequest.type === 'END_MATCH' ? 'End Match' : 'Suspend Match'}
              </span>
              . Do you approve this action?
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => { triggerHaptic(40); handleDeny(); }}
                className="py-3 px-4 rounded-md bg-[var(--ce-surface-raised)] hover:bg-[var(--ce-surface)] hover:border-[var(--ce-border)] text-[var(--ce-danger)] text-sm font-semibold border border-[var(--ce-border)]  transition-all"
              >
                Deny
              </button>
              <button
                onClick={() => { triggerHaptic(60); handleApprove(); }}
                className="py-3 px-4 rounded-md bg-[var(--ce-surface-raised)] hover:bg-[var(--ce-surface-raised)] text-[var(--ce-text)] text-sm font-bold    transition-all"
              >
                Approve
              </button>
            </div>
          </div>
        </div>
      )}

      <ScoreDisplay />

      {/* Step 1: Who won the point? */}
      <div className="mt-6">
        {phase === "PLAYING" && (
          <>
            <h2 data-score-prompt tabIndex={-1} className="ce-score-prompt">Who won the point?</h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => { triggerHaptic(); selectPointWinner("PLAYER"); }}
                className="ce-point-button"
              >
                {playerLabel}
              </button>
              <button
                onClick={() => { triggerHaptic(); selectPointWinner("OPPONENT"); }}
                className="ce-point-button"
              >
                {opponentLabel}
              </button>
            </div>

            <button
              type="button"
              onClick={() => { triggerHaptic(); undoLastPoint().catch(handleReportedWriteError); }}
              disabled={!canUndo}
              className="ce-secondary ce-action mt-2"
            >
              <Undo2 size={16} aria-hidden="true" />
              Undo last point
            </button>
          </>
        )}

        {/* Step 2: How did it end? (same options for both players) */}
        {phase === "POINT_DETAIL" && pendingPointWinner && (
          <div className="   duration-200">
            <div className="flex items-center justify-between mb-4">
              <p data-score-prompt tabIndex={-1} className="text-sm text-[var(--ce-text-muted)] font-medium">
                <span className="text-[var(--ce-text)] font-semibold">
                  {pendingPointWinner === "PLAYER" ? playerLabel : opponentLabel}
                </span>{" "}
                won — How did it end?
              </p>
              <button onClick={() => { triggerHaptic(); cancelPointDetail(); }} aria-label="Back to point winner" className="ce-scoring-tool">
                <Undo2 size={18} />
              </button>
            </div>

            <details className="ce-point-extras">
              <summary>Point note and flags</summary>
              <div className="space-y-3 pb-3"><PointNoteInput /><CriticalPointFlags /></div>
            </details>

            <div className="grid grid-cols-2 gap-2">
              {CLASSIFICATIONS.filter(
                (btn) => pendingPointWinner === score.currentServer || btn.value !== PointClassification.ACE
              ).map((btn) => (
                <button
                  key={btn.value}
                  onClick={() => { triggerHaptic(); selectClassification(btn.value).catch(handleReportedWriteError); }}
                  className="ce-secondary px-2 text-sm"
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 3: What type of winner? (only shown after selecting "Winner") */}
        {phase === "SHOT_DETAIL" && (
          <div className="   duration-200">
            <div className="flex items-center justify-between mb-4">
              <p data-score-prompt tabIndex={-1} className="text-sm text-[var(--ce-text-muted)] font-medium">
                What type of winner?
              </p>
              <button onClick={() => { triggerHaptic(); cancelPointDetail(); }} aria-label="Back to point winner" className="ce-scoring-tool">
                <Undo2 size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {SHOT_TYPES.map((btn) => (
                <button
                  key={btn.value}
                  onClick={() => { triggerHaptic(); confirmShotType(btn.value).catch(handleReportedWriteError); }}
                  className="ce-secondary px-2 text-sm"
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="ce-match-context">
        <TiebreakBadge />
      {/* Court side indicator (tiebreaks only) */}
      <CourtSideIndicator />

      {/* No-Ad deciding point indicator */}
      <NoAdIndicator />

      {/* Change ends banner */}
      <ChangeEndsBanner />

      {/* Manual switch sides button ("Other" changeover procedure) */}
      <ManualSwitchButton />

      {/* Pressure context prompt (Section 18.2) */}
      <div className="mt-4">
        <PressurePrompt />
      </div>

      </div>

      {/* Notes panel (Section 16 — game & match level) */}
      {(phase === "PLAYING" || phase === "POINT_DETAIL" || phase === "SHOT_DETAIL") && (
        <div className="mt-6">
          <NotesPanel />
        </div>
      )}

      {/* Play-by-Play Match History Timeline */}
      <PlayByPlayTimeline />
    </div>
  );
}
