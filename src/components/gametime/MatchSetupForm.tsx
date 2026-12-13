"use client";

import { useState, type FormEvent } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useMatchStore, type MatchSetup } from "@/stores/matchStore";
import { UploadBackupButton } from "@/components/guest/UploadBackupButton";

const PRESET_FORMATS = [
  { value: "BEST_OF_1", label: "1 set" },
  { value: "BEST_OF_3", label: "Best of 3" },
  { value: "BEST_OF_5", label: "Best of 5" },
] as const;
const PRESET_SURFACES = [
  { value: "HARD", label: "Hard" },
  { value: "CLAY", label: "Clay" },
  { value: "GRASS", label: "Grass" },
] as const;

const labelClass = "mb-1 block text-sm font-medium";
const fieldClass = "ce-field text-base";
const sectionClass = "min-w-0 border-t border-[var(--ce-border)] pt-2 md:pt-4";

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
  const [customFormat, setCustomFormat] = useState("");
  const [customSurface, setCustomSurface] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  const otherFormat = form.format === "";
  const otherSurface = form.surface === "";
  const playerMissing = form.playerName.trim() === "";
  const opponentMissing = form.opponentName.trim() === "";
  const customFormatInvalid = otherFormat && customFormat.length > 0 && customFormat.trim() === "";
  const customSurfaceInvalid = otherSurface && customSurface.length > 0 && customSurface.trim() === "";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (playerMissing || opponentMissing || customFormatInvalid || customSurfaceInvalid) {
      const target = playerMissing
        ? "player-name"
        : opponentMissing
          ? "opponent-name"
          : customFormatInvalid
            ? "custom-format"
            : "custom-surface";
      event.currentTarget.querySelector<HTMLInputElement>("#" + target)?.focus();
      return;
    }
    if (saving) return;

    setSaving(true);
    const finalForm = {
      ...form,
      playerName: form.playerName.trim(),
      opponentName: form.opponentName.trim(),
    };
    if (otherFormat && customFormat.trim()) finalForm.format = customFormat.trim();
    if (otherSurface && customSurface.trim()) finalForm.surface = customSurface.trim();
    try {
      await confirmSetup(finalForm);
    } catch {
      // GameTime displays the store's save error.
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="ce-page ce-setup">
      <header className="mb-3 md:mb-6">
        <h1 className="ce-title">New match</h1>
      </header>

      <form noValidate onSubmit={handleSubmit} aria-busy={saving}>
        <div className="grid gap-3 md:grid-cols-2 md:gap-8">
          <section aria-labelledby="setup-players" className={sectionClass}>
            <h2 id="setup-players" className="mb-2 md:mb-4 text-base font-semibold">Players</h2>
            <div className="space-y-2 md:space-y-4">
              <div>
                <label htmlFor="player-name" className={labelClass}>Your name</label>
                <input
                  id="player-name"
                  type="text"
                  required
                  maxLength={64}
                  value={form.playerName}
                  onChange={(event) => setForm({ ...form, playerName: event.target.value })}
                  aria-invalid={submitted && playerMissing}
                  aria-describedby={submitted && playerMissing ? "player-name-error" : undefined}
                  className={fieldClass}
                />
                {submitted && playerMissing && <p id="player-name-error" role="alert" className="mt-2 text-sm text-[var(--ce-danger)]">Enter your name.</p>}
              </div>
              <div>
                <label htmlFor="opponent-name" className={labelClass}>Opponent</label>
                <input
                  id="opponent-name"
                  type="text"
                  required
                  maxLength={64}
                  value={form.opponentName}
                  onChange={(event) => setForm({ ...form, opponentName: event.target.value })}
                  aria-invalid={submitted && opponentMissing}
                  aria-describedby={submitted && opponentMissing ? "opponent-name-error" : undefined}
                  className={fieldClass}
                />
                {submitted && opponentMissing && <p id="opponent-name-error" role="alert" className="mt-2 text-sm text-[var(--ce-danger)]">Enter your opponent’s name.</p>}
              </div>

              <fieldset>
                <legend className={labelClass}>First server</legend>
                <div className="grid grid-cols-2 gap-2">
                  {(["PLAYER", "OPPONENT"] as const).map((who) => {
                    const name = who === "PLAYER" ? form.playerName || "You" : form.opponentName || "Opponent";
                    return (
                      <label key={who} className="flex min-h-11 min-w-0 cursor-pointer items-center gap-2 rounded-md border border-[var(--ce-control-border)] bg-[var(--ce-surface)] px-3 py-2 text-sm hover:bg-[var(--ce-surface-raised)] has-[:checked]:border-[var(--ce-focus)]">
                        <input
                          type="radio"
                          name="first-server"
                          checked={form.firstServer === who}
                          onChange={() => setForm({ ...form, firstServer: who })}
                          className="size-4 shrink-0 accent-[var(--ce-focus)]"
                        />
                        <span className="min-w-0 truncate" title={name}>{name}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            </div>
          </section>

          <section aria-labelledby="setup-format" className={sectionClass}>
            <h2 id="setup-format" className="mb-2 md:mb-4 text-base font-semibold">Match rules</h2>
            <div className="space-y-2 md:space-y-4">
              <div>
                <label htmlFor="match-format" className={labelClass}>Match format</label>
                <select id="match-format" className={fieldClass} value={form.format} onChange={(event) => setForm({ ...form, format: event.target.value })}>
                  {PRESET_FORMATS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                  <option value="">Other</option>
                </select>
                {otherFormat && (
                  <div className="mt-3">
                    <label htmlFor="custom-format" className={labelClass}>Custom format <span className="ce-muted font-normal">(optional)</span></label>
                    <input
                      id="custom-format"
                      maxLength={64}
                      className={fieldClass}
                      value={customFormat}
                      onChange={(event) => setCustomFormat(event.target.value)}
                      aria-invalid={submitted && customFormatInvalid}
                      aria-describedby={submitted && customFormatInvalid ? "custom-format-error" : undefined}
                      placeholder="e.g. 8-game pro set"
                    />
                    {submitted && customFormatInvalid && <p id="custom-format-error" role="alert" className="mt-2 text-sm text-[var(--ce-danger)]">Enter a custom format or leave it blank.</p>}
                  </div>
                )}
              </div>
              <div>
                <label htmlFor="match-surface" className={labelClass}>Surface</label>
                <select id="match-surface" className={fieldClass} value={form.surface} onChange={(event) => setForm({ ...form, surface: event.target.value })}>
                  {PRESET_SURFACES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                  <option value="">Other</option>
                </select>
                {otherSurface && (
                  <div className="mt-3">
                    <label htmlFor="custom-surface" className={labelClass}>Custom surface <span className="ce-muted font-normal">(optional)</span></label>
                    <input
                      id="custom-surface"
                      maxLength={64}
                      className={fieldClass}
                      value={customSurface}
                      onChange={(event) => setCustomSurface(event.target.value)}
                      aria-invalid={submitted && customSurfaceInvalid}
                      aria-describedby={submitted && customSurfaceInvalid ? "custom-surface-error" : undefined}
                      placeholder="e.g. Indoor carpet"
                    />
                    {submitted && customSurfaceInvalid && <p id="custom-surface-error" role="alert" className="mt-2 text-sm text-[var(--ce-danger)]">Enter a custom surface or leave it blank.</p>}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                aria-expanded={showAdvanced}
                aria-controls="advanced-match-rules"
                className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-2 text-left text-sm font-medium hover:bg-[var(--ce-surface-raised)]"
              >
                Advanced scoring rules
                <ChevronDown aria-hidden="true" size={16} className={showAdvanced ? "rotate-180" : undefined} />
              </button>

              <div id="advanced-match-rules" hidden={!showAdvanced} className="space-y-2 md:space-y-4">
                <div>
                  <label htmlFor="scoring-format" className={labelClass}>Deuce scoring</label>
                  <select
                    id="scoring-format"
                    className={fieldClass}
                    value={form.scoringFormat}
                    onChange={(event) => setForm({ ...form, scoringFormat: event.target.value === "no-ad" ? "no-ad" : "ad" })}
                  >
                    <option value="ad">Advantage</option>
                    <option value="no-ad">No-ad (deciding point)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="changeovers" className={labelClass}>Changeovers</label>
                  <select
                    id="changeovers"
                    className={fieldClass}
                    value={form.tiebreakProcedure}
                    onChange={(event) => {
                      const value = event.target.value;
                      setForm({ ...form, tiebreakProcedure: value === "coman" || value === "manual" ? value : "standard" });
                    }}
                  >
                    <option value="standard">Standard</option>
                    <option value="coman">Coman</option>
                    <option value="manual">Manual</option>
                  </select>
                </div>
                {form.format === "BEST_OF_3" && (
                  <div>
                    <label htmlFor="third-set-format" className={labelClass}>Deciding set</label>
                    <select
                      id="third-set-format"
                      className={fieldClass}
                      value={form.thirdSetFormat}
                      onChange={(event) => setForm({ ...form, thirdSetFormat: event.target.value === "10-point-match-tiebreak" ? "10-point-match-tiebreak" : "full-set" })}
                    >
                      <option value="full-set">Full set</option>
                      <option value="10-point-match-tiebreak">10-point match tiebreak</option>
                    </select>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ce-border)] pt-3 md:mt-6 md:pt-4">
          <UploadBackupButton />
          <button type="submit" disabled={saving} className="ce-primary flex min-h-12 w-full items-center justify-center gap-2 px-5 text-sm sm:w-auto">
            {saving ? "Starting match…" : "Start match"}
            <ChevronRight aria-hidden="true" size={18} />
          </button>
        </div>
      </form>
    </div>
  );
}
