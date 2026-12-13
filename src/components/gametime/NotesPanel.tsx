"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useMatchStore } from "@/stores/matchStore";
import { useProfileStore } from "@/stores/profileStore";
import { isVoiceDictationAllowed } from "@/lib/privacy";
import { useSpeechToText } from "@/hooks/useSpeechToText";
import {
  Mic,
  MicOff,
  ChevronDown,
  ChevronUp,
  FileText,
  Save,
} from "lucide-react";

// Re-export enhanced PointNoteInput with quick tags and unified voice/typing state
export { PointNoteInput } from "./ScoringInterface";


/** Expandable panel for point, game-level and match-level notes */
export function NotesPanel() {
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<"point" | "game" | "match">("point");
  const [gameNote, setGameNote] = useState("");
  const [matchNote, setMatchNote] = useState("");
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const pendingPointNote = useMatchStore((s) => s.pendingPointNote);
  const setPointNote = useMatchStore((s) => s.setPointNote);
  const saveGameNote = useMatchStore((s) => s.saveGameNote);
  const saveMatchNote = useMatchStore((s) => s.saveMatchNote);
  const profile = useProfileStore((s) => s.profile);
  const voiceAllowed = isVoiceDictationAllowed(profile);

  const { transcript, isListening, isSupported, toggle, reset } = useSpeechToText();
  const [textBeforeDictation, setTextBeforeDictation] = useState("");

  const currentText =
    activeTab === "point" ? pendingPointNote : activeTab === "game" ? gameNote : matchNote;

  const setCurrentText = useCallback(
    (text: string) => {
      if (activeTab === "point") setPointNote(text);
      else if (activeTab === "game") setGameNote(text);
      else setMatchNote(text);
    },
    [activeTab, setPointNote]
  );

  const handleToggle = () => {
    if (isListening) {
      const combined = textBeforeDictation
        ? `${textBeforeDictation} ${transcript}`.trim()
        : transcript.trim();
      if (combined) setCurrentText(combined);
      reset();
    } else {
      setTextBeforeDictation(currentText);
      toggle();
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setCurrentText(e.target.value);
  };


  const handleTabChange = (nextTab: "point" | "game" | "match") => {
    if (nextTab === activeTab) return;

    const sourceText = currentText.trim();
    const targetText =
      nextTab === "point" ? pendingPointNote : nextTab === "game" ? gameNote : matchNote;

    // Fast-paced tennis auto-transfer: if user typed/dictated text in source tab and target is empty, transfer it over!
    if (sourceText && !targetText.trim()) {
      if (nextTab === "point") setPointNote(sourceText);
      else if (nextTab === "game") setGameNote(sourceText);
      else setMatchNote(sourceText);

      // Clear source text if it was gameNote or matchNote
      if (activeTab === "game") setGameNote("");
      else if (activeTab === "match") setMatchNote("");
      else if (activeTab === "point") setPointNote("");
    }

    if (isListening) {
      setTextBeforeDictation(sourceText);
    }
    setActiveTab(nextTab);
  };

  const handleSave = useCallback(async () => {
    if (activeTab === "point" && pendingPointNote.trim()) {
      setSavedFeedback("Point note attached for next point!");
    } else if (activeTab === "game" && gameNote.trim()) {
      await saveGameNote(gameNote);
      if (mountedRef.current) {
        setGameNote("");
        setSavedFeedback("Game note saved!");
      }
    } else if (activeTab === "match" && matchNote.trim()) {
      await saveMatchNote(matchNote);
      if (mountedRef.current) {
        setMatchNote("");
        setSavedFeedback("Match note saved!");
      }
    }
    if (mountedRef.current) {
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = window.setTimeout(() => {
        setSavedFeedback(null);
        feedbackTimerRef.current = null;
      }, 2000);
    }
  }, [activeTab, pendingPointNote, gameNote, matchNote, saveGameNote, saveMatchNote]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  return (
    <div className="border border-[var(--ce-border)] rounded-md overflow-hidden bg-[var(--ce-surface)]">
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
        className="w-full flex items-center justify-between min-h-11 px-3 text-sm font-semibold text-[var(--ce-text-muted)] hover:text-[var(--ce-text-muted)] transition-colors"
      >
        <span className="flex items-center gap-2">
          <FileText size={13} />
          Point, Game &amp; Match Notes
        </span>
        {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>

      {isExpanded && (
        <div className="px-4 pb-4 space-y-3    duration-200">
          {/* Tab switcher */}
          <div className="flex gap-1 bg-[var(--ce-surface-raised)] rounded-lg p-0.5">
            {(["point", "game", "match"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => handleTabChange(tab)}
                aria-pressed={activeTab === tab}
                className={`flex-1 min-h-11 text-xs font-medium py-1.5 rounded-md transition-all capitalize ${
                  activeTab === tab
                    ? "bg-[var(--ce-surface)] text-[var(--ce-text)] font-semibold underline underline-offset-4"
                    : "text-[var(--ce-text-muted)] hover:text-[var(--ce-text-muted)]"
                }`}
              >
                {tab} Note
              </button>
            ))}
          </div>

          {/* Text area with voice */}
          <div className="relative">
            <textarea
              aria-label={`${activeTab} note`}
              value={currentText}
              onChange={handleChange}
              maxLength={4000}
              placeholder={
                activeTab === "point"
                  ? "Point note (attached when point is recorded)…"
                  : activeTab === "game"
                  ? "Notes about this game…"
                  : "General match observations…"
              }
              rows={2}
              className="w-full bg-[var(--ce-surface)] border border-[var(--ce-border)] rounded-lg px-3 py-2 pr-14 text-sm text-[var(--ce-text)] placeholder:text-[var(--ce-text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--ce-focus)] focus:border-[var(--ce-border)] transition-all resize-none"
            />
            {isSupported && voiceAllowed && (
              <button
                type="button"
                onClick={handleToggle}
                aria-label={isListening ? "Stop voice dictation" : "Start voice dictation (uses browser speech service)"}
                className={`absolute right-1 top-1 size-11 grid place-items-center rounded-md transition-all ${
                  isListening
                    ? "text-[var(--ce-danger)] bg-[var(--ce-surface-raised)] "
                    : "text-[var(--ce-text-muted)] hover:text-[var(--ce-text-muted)] hover:bg-[var(--ce-surface-raised)]"
                }`}
                title={
                  isListening ? "Stop dictation" : "Start voice dictation (uses browser speech service)"
                }
              >
                {isListening ? <MicOff size={14} /> : <Mic size={14} />}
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
            <p className="text-[10px] text-[var(--ce-danger)] flex items-center gap-1 ">
              <span className="w-1.5 h-1.5 bg-[var(--ce-surface-raised)] rounded-full" />
              Listening…
            </p>
          )}

          {/* Save button */}
          <div className="flex items-center gap-2">
            {activeTab !== "point" && (
              <button
                onClick={handleSave}
                disabled={!currentText.trim()}
                className={`flex min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  currentText.trim()
                    ? "bg-[var(--ce-surface-raised)] text-[var(--ce-text)] hover:bg-[var(--ce-surface-raised)]  "
                    : "bg-[var(--ce-surface-raised)] text-[var(--ce-text-muted)] cursor-not-allowed"
                }`}
              >
                <Save size={12} />
                Save
              </button>
            )}

            {activeTab === "point" && currentText.trim() && (
              <span className="text-xs text-[var(--ce-text-muted)]">
                ✓ Attached to point (saved on point confirm)
              </span>
            )}

            {savedFeedback && (
              <span role="status" aria-live="polite" className="text-xs text-[var(--ce-success)] duration-300">
                ✓ {savedFeedback}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
