"use client";

import { useState } from "react";
import { useMatchStore, type MatchSetup } from "@/stores/matchStore";
import { ChevronRight, CircleDot, Settings2 } from "lucide-react";

const PRESET_FORMATS = ["BEST_OF_1", "BEST_OF_3", "BEST_OF_5"] as const;
const PRESET_SURFACES = ["HARD", "CLAY", "GRASS"];

export function MatchSetupForm() {
  const confirmSetup = useMatchStore((s) => s.confirmSetup);

  const [form, setForm] = useState<MatchSetup>({
    playerName: "",
    opponentName: "",
    format: "BEST_OF_3",
    surface: "HARD",
    firstServer: "PLAYER",
    tiebreakProcedure: "standard",
    thirdSetFormat: "full-set",
    scoringFormat: "ad",
  });

  const [showCustomFormat, setShowCustomFormat] = useState(false);
  const [customFormat, setCustomFormat] = useState("");
  const [showCustomSurface, setShowCustomSurface] = useState(false);
  const [customSurface, setCustomSurface] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);

  const canStart = form.playerName.trim() !== "" && form.opponentName.trim() !== "";

  const handleSubmit = async () => {
    if (!canStart) return;
    const finalForm = { ...form };
    if (showCustomFormat && customFormat.trim()) {
      finalForm.format = customFormat.trim();
    }
    if (showCustomSurface && customSurface.trim()) {
      finalForm.surface = customSurface.trim();
    }
    await confirmSetup(finalForm).catch(() => {
      // GameTime displays the store's save error.
    });
  };

  const formatLabel = (fmt: string) =>
    fmt === "BEST_OF_1" ? "1 Set" : fmt === "BEST_OF_3" ? "Best of 3" : "Best of 5";

  // Only show 3rd-set format when Best of 3 (the only format where it applies)
  const showThirdSetOption = form.format === "BEST_OF_3" && !showCustomFormat;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 md:px-8 md:py-10">
      <header className="mb-6 border-b border-[#344139] pb-5">
        <p className="ce-kicker mb-2">GameTime</p>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight">New Match</h1>
        <p className="mt-2 text-sm text-[#98a69d]">Set match details before scoring.</p>
      </header>

      <div className="ce-panel p-4 md:p-6 space-y-6">
        {/* Player Name */}
        <div>
          <label htmlFor="player-name" className="ce-kicker block mb-2">Your Name</label>
          <input
            id="player-name"
            type="text"
            value={form.playerName}
            onChange={(e) => setForm({ ...form, playerName: e.target.value })}
            placeholder="e.g. Alex"
            className="ce-field"
          />
        </div>

        {/* Opponent Name */}
        <div>
          <label htmlFor="opponent-name" className="ce-kicker block mb-2">Opponent</label>
          <input
            id="opponent-name"
            type="text"
            value={form.opponentName}
            onChange={(e) => setForm({ ...form, opponentName: e.target.value })}
            placeholder="e.g. Jordan"
            className="ce-field"
          />
        </div>

        {/* Match Format */}
        <div>
          <p className="ce-kicker mb-2">Match Format</p>
          <div className="grid grid-cols-4 gap-2">
            {PRESET_FORMATS.map((fmt) => {
              const isActive = !showCustomFormat && form.format === fmt;
              return (
                <button
                  key={fmt}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    setShowCustomFormat(false);
                    setForm({ ...form, format: fmt });
                  }}
                  className={`py-3 rounded-xl text-sm font-medium border transition-all ${
                    isActive
                      ? "bg-[#285d43] border-[#3d7459] text-[#f7f9f6]"
                      : "ce-secondary text-[#98a69d]"
                  }`}
                >
                  {formatLabel(fmt)}
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={showCustomFormat}
              onClick={() => {
                setShowCustomFormat(true);
                setForm({ ...form, format: "" });
              }}
              className={`py-3 rounded-xl text-sm font-medium border transition-all ${
                showCustomFormat
                  ? "bg-[#285d43] border-[#3d7459] text-[#f7f9f6]"
                  : "ce-secondary text-[#98a69d]"
              }`}
            >
              Other
            </button>
          </div>
          {showCustomFormat && (
            <input
              type="text"
              value={customFormat}
              onChange={(e) => setCustomFormat(e.target.value)}
              placeholder="e.g. 8-game pro set"
              autoFocus
              className="ce-field mt-3"
            />
          )}
        </div>

        {/* Surface */}
        <div>
          <p className="ce-kicker mb-2">Surface</p>
          <div className="grid grid-cols-4 gap-2">
            {PRESET_SURFACES.map((s) => {
              const isActive = !showCustomSurface && form.surface === s;
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    setShowCustomSurface(false);
                    setForm({ ...form, surface: s });
                  }}
                  className={`py-2.5 rounded-xl text-xs font-medium border transition-all capitalize ${
                    isActive
                      ? "bg-[#285d43] border-[#3d7459] text-[#f7f9f6]"
                      : "ce-secondary text-[#98a69d]"
                  }`}
                >
                  {s.toLowerCase()}
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={showCustomSurface}
              onClick={() => {
                setShowCustomSurface(true);
                setForm({ ...form, surface: "" });
              }}
              className={`py-2.5 rounded-xl text-xs font-medium border transition-all ${
                showCustomSurface
                  ? "bg-[#285d43] border-[#3d7459] text-[#f7f9f6]"
                  : "ce-secondary text-[#98a69d]"
              }`}
            >
              Other
            </button>
          </div>
          {showCustomSurface && (
            <input
              type="text"
              value={customSurface}
              onChange={(e) => setCustomSurface(e.target.value)}
              placeholder="e.g. Indoor carpet"
              autoFocus
              className="ce-field mt-3"
            />
          )}
        </div>

        {/* First Server */}
        <div>
          <p className="ce-kicker mb-2">First Server</p>
          <div className="grid grid-cols-2 gap-3">
            {(["PLAYER", "OPPONENT"] as const).map((who) => {
              const isActive = form.firstServer === who;
              const displayName = who === "PLAYER" ? (form.playerName || "You") : (form.opponentName || "Opponent");
              return (
                <button
                  key={who}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setForm({ ...form, firstServer: who })}
                  className={`flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-medium border transition-all ${
                    isActive
                      ? "bg-[#285d43] border-[#3d7459] text-[#f7f9f6]"
                      : "ce-secondary text-[#98a69d]"
                  }`}
                >
                  <CircleDot size={14} />
                  {displayName}
                </button>
              );
            })}
          </div>
        </div>

        {/* Advanced Scoring Options Toggle */}
        <div>
          <button
            onClick={() => setShowAdvanced(!showAdvanced)}
            aria-expanded={showAdvanced}
            className="ce-secondary flex w-full items-center justify-center gap-2 px-4 text-sm"
          >
            <Settings2 size={15} />
            <span>{showAdvanced ? 'Hide' : 'Show'} Advanced Scoring Rules</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-500 ml-1">Optional</span>
          </button>

          {showAdvanced && (
            <div className="mt-4 space-y-5 p-4 rounded-xl bg-slate-900/50 border border-slate-800 animate-in fade-in slide-in-from-top-2 duration-200">

              {/* Scoring Format (Ad vs No-Ad) */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Scoring Format
                  <span className="ml-2 text-slate-600 normal-case font-normal">Deuce behavior</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { value: 'ad' as const, label: 'Advantage', desc: 'Standard deuce' },
                    { value: 'no-ad' as const, label: 'No-Ad', desc: 'Sudden death at 40-40' },
                  ]).map((opt) => {
                    const isActive = form.scoringFormat === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => setForm({ ...form, scoringFormat: opt.value })}
                        className={`py-3 rounded-xl text-sm font-medium border transition-all ${
                          isActive
                            ? "bg-[#285d43] border-[#3d7459] text-[#f7f9f6]"
                            : "ce-secondary text-[#98a69d]"
                        }`}
                      >
                        <div className="font-semibold">{opt.label}</div>
                        <div className={`text-[10px] mt-1 ${isActive ? 'text-[#dfe7e1]' : 'text-[#98a69d]'}`}>{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Changeover Procedure
                  <span className="ml-2 text-slate-600 normal-case font-normal">When to switch sides</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { value: 'standard' as const, label: 'Standard', desc: 'End of every odd game (1st, 3rd, 5th, etc.)' },
                    { value: 'coman' as const, label: 'Coman', desc: 'After 1st, then every 4' },
                    { value: 'manual' as const, label: 'Manually Adjust', desc: 'No auto-changeovers' },
                  ]).map((opt) => {
                    const isActive = form.tiebreakProcedure === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => setForm({ ...form, tiebreakProcedure: opt.value })}
                        className={`py-3 rounded-xl text-sm font-medium border transition-all ${
                          isActive
                            ? "bg-[#285d43] border-[#3d7459] text-[#f7f9f6]"
                            : "ce-secondary text-[#98a69d]"
                        }`}
                      >
                        <div className="font-semibold">{opt.label}</div>
                        <div className={`text-[10px] mt-1 ${isActive ? 'text-[#dfe7e1]' : 'text-[#98a69d]'}`}>{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Third Set Format (only for Best of 3) */}
              {showThirdSetOption && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    Deciding Set Format
                    <span className="ml-2 text-slate-600 normal-case font-normal">3rd set rules</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {([
                      { value: 'full-set' as const, label: 'Full Set', desc: 'Normal set play' },
                      { value: '10-point-match-tiebreak' as const, label: 'Match Tiebreak', desc: 'First to 10 points' },
                    ]).map((opt) => {
                      const isActive = form.thirdSetFormat === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => setForm({ ...form, thirdSetFormat: opt.value })}
                          className={`py-3 rounded-xl text-sm font-medium border transition-all ${
                            isActive
                              ? "bg-[#285d43] border-[#3d7459] text-[#f7f9f6]"
                              : "ce-secondary text-[#98a69d]"
                          }`}
                        >
                          <div className="font-semibold">{opt.label}</div>
                          <div className={`text-[10px] mt-1 ${isActive ? 'text-[#dfe7e1]' : 'text-[#98a69d]'}`}>{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Start Button */}
        <button
          onClick={handleSubmit}
          disabled={!canStart}
          className="ce-primary mt-4 flex w-full items-center justify-center gap-2 px-5"
        >
          Start Match
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}
