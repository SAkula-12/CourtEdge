# Recovered Antigravity report

- Baseline checkout: `5071aa5`
- Parent conversation: `3ee7812e-0818-426c-a40f-4f2b121846fa`
- Specialist conversation: `0db84a7d-eb49-42b8-9093-d89e894b1290`
- Saved message: `1b8cd4b8-e837-4a01-a3f9-7c3cc2b8b4ef.json`
- Saved timestamp: `2026-11-27T21:59:34.324039500Z`

Historical specialist output. Assertions, citations, and proposals retain their original status. See the [archive index](README.md) for corroboration and outstanding work.

---

# CourtEdge Read-Only UI/UX, Ergonomics & Design System Audit

**Scope:** Read-only inspection across `src/app/**`, `src/components/**`, `src/stores/matchStore.ts`, `src/stores/profileStore.ts`, `.courtedge/CONVENTIONS.md`, and `.courtedge/DECISIONS.md`. No files were modified.

---

## Executive Summary (Top Findings)

1. **Mandatory 2–3+ Tap Point Flow & Missing Quick/Skip UX:** `ScoringInterface.tsx` has **no Quick Mode** and **no Skip button** in `POINT_DETAIL` or `SHOT_DETAIL`. Every point forces 2 taps (`Ace` / `Forced Error` / `Unforced Error`) or 3 taps (`Winner` -> 9-shot grid), while placing `PointNoteInput` and `CriticalPointFlags` *above* the classification buttons (`ScoringInterface.tsx:1452-1470`) pushes the primary action buttons down on mobile.
2. **Thumb-Zone Collisions & Undersized Touch Targets (<44px):** `AIAssistantButton` (`fixed bottom-20 right-4 z-50`, `AIAssistantButton.tsx:8`) floats over the lower-right courtside thumb zone on `/gametime` right above the `h-16` bottom nav (`Navigation.tsx:106`). At least 10 interactive controls in Gametime fall well below `44x44px` (down to `14x14px` on `PressurePrompt.tsx:62-67` and `26x26px` on `ScoringInterface.tsx:1447,1481`).
3. **Outdoor Sunlight Contrast & Server Visibility Issues:** `ScoreDisplay` (`ScoringInterface.tsx:328,341`) signals the server with an `8px` dot (`w-2 h-2 bg-yellow-400 rounded-full`), and the codebase relies heavily on `text-slate-500` (~3.7:1) and `text-slate-600` (~2.3:1) on `bg-slate-900`/`bg-slate-950`, failing WCAG AA and washing out under glare.
4. **Severe Design Token Drift:** `.courtedge/CONVENTIONS.md:25-45` defines `emerald-600` as the primary accent and `bg-slate-800/50 rounded-2xl` cards, yet the app mixes **5+ primary button accents** (`blue-600`, `indigo-600`, `emerald-600`, `violet-600`, `amber-600`, `teal-600`), uses non-existent Tailwind classes (`hover:bg-slate-750`, `hover:bg-slate-850`), and leaves `pb-safe` (`Navigation.tsx:106`) undefined.
5. **Multiple Dead Flows & Broken Promises:** All 3 CTA buttons on `src/app/page.tsx`, `AIAssistantButton.tsx`, `data/page.tsx`, `learn/page.tsx`, and `"Save & View Recap"` (`ScoringInterface.tsx:750,1080-1084`) are non-functional or loop back to an empty setup form; `/claim-match` redirects to non-existent `/dashboard` (`claim-match/page.tsx:34`).

---

## 1. Courtside One-Handed Ergonomics & Tapping Friction (Gametime)

### A. Taps / Steps Per Point (`ScoringInterface.tsx` + `matchStore.ts`)
- **No Quick Mode / No Skip Detail:** `matchStore.ts:498-515` transitions unconditionally `PLAYING` -> `POINT_DETAIL` -> (`SHOT_DETAIL` if `WINNER`) -> `PLAYING`. There is no 1-tap score-only toggle and no `"Skip"` button in `ScoringInterface.tsx:1438-1498`.
- **Exact tap counts per point:**
  - **Ace / Forced Error / Unforced Error:** **2 taps** (`PLAYING` tap `{playerLabel}` or `{opponentLabel}` at `ScoringInterface.tsx:1379-1390` -> `POINT_DETAIL` tap classification at `L1459-1469`). Note: `Ace` is filtered out when the receiver won (`L1459-1460`), leaving 3 classification buttons for receiver-won points and 4 for server-won points.
  - **Winner (either player):** **3 taps** (`PLAYING` winner `L1379-1390` -> `POINT_DETAIL` `"Winner"` `L283, L1462` -> `SHOT_DETAIL` 9-button `SHOT_TYPES` grid `L291-301, L1486-1496`).
  - **Point with tag/flag/note:** **4–6+ taps** + keyboard/mic interaction. Crucially, `<PointNoteInput />` (`L1454`) and `<CriticalPointFlags />` (`L1455`) are rendered **above** the `CLASSIFICATIONS` buttons (`L1458-1470`), forcing the user to scroll or reach past optional metadata on `375px` screens to complete every single point.
  - **Mid-match Tiebreak / Deciding Set Interruption:** Even though `MatchSetupForm.tsx:278-307` captures `thirdSetFormat`, `DecisionModal` (`ScoringInterface.tsx:467-641`) interrupts at 6-6 or 1-1 sets and requires **2–3 taps** (`Play Tiebreak` -> optional numeric input -> `Start Tiebreak`).

### B. Thumb-Zone Layout, Hit Targets & Undo Safety
- **Vertical Stack Pushes Primary Actions Out of Lower Thumb Zone:**
  - `ScoringInterface.tsx:1170-1510` stacks vertically: Top Action Bar (`L1170-1229`) -> `ScoreDisplay` (`L1354`) -> `CourtSideIndicator` (`L1357`) -> `NoAdIndicator` (`L1360`) -> `ChangeEndsBanner` (`L1363`) -> `ManualSwitchButton` (`L1366`) -> `PressurePrompt` (`L1370`) -> **Winner Buttons** (`L1378-1391`) -> `Undo / Game Done` (`L1415-1430`) -> `NotesPanel` (`L1504`) -> `PlayByPlayTimeline` (`L1509`).
  - On mobile, `ManualSwitchButton` (`py-2.5` full-width button above the scoring zone) + `PressurePrompt` + `ChangeEndsBanner` push the primary `PLAYER` / `OPPONENT` buttons into the mid-screen while `NotesPanel` and `PlayByPlayTimeline` sit in the prime bottom thumb area.
- **Floating UI Collisions:**
  - `layout.tsx:23` (`pb-20 md:pb-0`) + `Navigation.tsx:106-127` (`fixed bottom-0 h-16`, plus `MobileOfflineBar` `L157` when offline) + `AIAssistantButton.tsx:8` (`fixed bottom-20 right-4 z-50`, `56x56px` circle) are rendered on **all** routes including `/gametime`, `/live-score/[matchId]`, and `/live-view/[matchId]`. On `375px` mobile, the floating AI button sits directly over the bottom-right interactive area.
- **Touch Targets Below WCAG / HIG Minimum (`44x44px`):**
  - `PressurePrompt.tsx:62-67`: Dismiss `X` button has **no padding** around `<X size={14} />` (`14x14px` target!). `Auto-flag as Critical` button (`L81`) is `px-3 py-1` (~26px tall).
  - `ScoringInterface.tsx:1447-1449, 1481-1483`: Back/Cancel button in `POINT_DETAIL` & `SHOT_DETAIL` is `p-1` + `18px` icon (`26x26px`) in the top-right corner.
  - `ScoringInterface.tsx:372-378`: `ChangeEndsBanner` dismiss `X` is `p-1.5` + `16px` (`28x28px`).
  - `ScoringInterface.tsx:1178-1225`: Header Share (`px-2.5 py-1.5`), Suspend (`px-2.5 py-1.5`), Game Done (`px-3 py-1.5`) pills are ~28–30px tall and crowded at top-right next to `TiebreakBadge` + `SyncIndicator`.
  - `CriticalPointFlags.tsx:56`: Flag chips use `px-3 py-1.5` (~28px tall).
  - `NotesPanel.tsx:158-170`: Mic button is `p-1` (`22x22px`), tab buttons (`L131`) are `py-1.5` (~28px tall).
  - `ScoringInterface.tsx:228-235, 251-262`: `QUICK_TAGS` pills use `py-1.5` (~30px tall); Mic button uses `p-1.5` (`28x28px`).
- **Undo Ergonomics:**
  - `Undo Last Point` (`ScoringInterface.tsx:1416-1422`) sits directly below the primary `PLAYER` / `OPPONENT` buttons in `grid-cols-2 gap-3` right beside `Game Done` (`L1423-1429`) — easy to hit by mistake with a sweaty thumb, with no confirmation or toast-undo pattern, and is completely disabled after `recoverActiveMatch()` (`matchStore.ts:1500-1501` resets `undoStack: []`, `canUndo: false`).

### C. Outdoor Readability & Sunlight Glare
- **Subtle Server Indicator:** `ScoreDisplay` (`ScoringInterface.tsx:327-329, 340-342`) uses an `8px` dot (`w-2 h-2 bg-yellow-400 rounded-full`) with no text label or row highlight — hard to spot between points in direct sun.
- **Scoreboard Hierarchy & Numerals:** `ScoreDisplay` (`L314-348`) uses `text-xl` (Sets/Games) and `text-2xl` (Points) without `tabular-nums`, and places `blue-400` Sets next to `white` Games and `emerald-400` Points on `bg-slate-900` (`#0f172a`). Under sunlight glare, `bg-slate-900` + translucent badges (`bg-emerald-500/10`, `bg-blue-500/10`) lose figure-ground contrast.
- **Failing Contrast Ratios:** `text-slate-500` (`#64748b`, ~3.7:1 on `#0f172a`) and `text-slate-600` (`#475569`, ~2.3:1) appear on critical labels/placeholders/hints across `ScoringInterface.tsx:316,402,432,433`, `MatchSetupForm.tsx:64,76,211,221,240`, `PlayByPlayTimeline.tsx:214,237`, and `profile/page.tsx:74,287,348,431`.

### D. Onboarding & Pre-Match Friction (Time to First Point)
- **Scoring is NOT gated behind `OnboardingWizard`:** `gametime/page.tsx` does not check `useProfileStore` or `hasCompletedOnboarding`. `OnboardingWizard` only auto-opens when visiting `/profile` (`profile/page.tsx:99-103`).
- **However, `MatchSetupForm.tsx` gates scoring strictly:**
  - `gametime/page.tsx:68-71` (and `matchStore.ts:1300-1302` setting `phase: 'SETUP'`) lands directly on `MatchSetupForm`.
  - `MatchSetupForm.tsx:30`: `canStart = form.playerName.trim() !== "" && form.opponentName.trim() !== ""`. It does **not** pre-fill `playerName` from `useProfileStore`, has **no "Quick Start / Guest Match"** preset, and forces two mandatory text-input entries on mobile (~15–30s, 10+ keystrokes/taps) before Point 1 can be scored.
- **`OnboardingWizard.tsx` Friction & Bugs (on `/profile`):**
  - 4-step modal (`Personal` -> `Player` -> `Goals` -> `Weaknesses`) with **no "Skip for now"** (`Cancel` at `L619` discards progress).
  - Step 1 (`L189-192`) requires `name`, `age`, **and `location`** via `GlobalCitySearch.tsx:43-50,90-94`, which calls external `nominatim.openstreetmap.org` — **breaks offline**, violating ADR-003/offline-first requirements!
  - `OnboardingWizard.tsx:202`: `canProceed` `useCallback` omits `location`, `isMinor`, and `parentEmail` from its dependency array (known pitfall).
  - `OnboardingWizard.tsx:196, 517-532`: Selecting `"Custom Goal…"` sets `primaryGoal = '__custom__'`, which satisfies `primaryGoal.trim().length > 0` even if `customGoal` is empty.
  - `GlobalCitySearch.tsx:411`: `error={!location && location !== undefined}` is dead logic (never true when `location` is `undefined`).

---

## 2. Design System & Token Drift

`.courtedge/CONVENTIONS.md:25-45` specifies:
- Page bg `bg-slate-950`, Cards `bg-slate-800/50 rounded-2xl border border-slate-700/50 p-6`, Primary CTA `bg-emerald-600`, Gradient `from-emerald-400 to-teal-300`.

**Observed drift across the codebase:**
1. **Primary Color Chaos (6 competing accents):**
   - `Navigation.tsx:80,93,118`: Brand gradient `from-blue-400 to-emerald-400`; active nav `bg-blue-600` (desktop) / `text-blue-400` (mobile).
   - `AIAssistantButton.tsx:8`, `gametime/page.tsx:76,86`, `MatchSetupForm.tsx:318`: `from-blue-600 to-indigo-600`.
   - `MatchSetupForm.tsx`: **6 different active colors in one screen** — Format `bg-blue-600` (`L95`), Surface `bg-emerald-600` (`L144`), First Server `bg-indigo-600` (`L191`), Scoring Format `bg-violet-600` (`L235`), Changeover `bg-amber-600` (`L265`), Deciding Set `bg-teal-600` (`L296`).
   - `ScoringInterface.tsx`: Player `bg-blue-600` (`L1381`), Opponent `bg-indigo-600` (`L1387`), Game Done / Finish Match `emerald-600` (`L747,L1121,L1409`), Share `blue-500` (`L1180`), Suspend `amber-500` (`L1192`), Transfer `indigo-600/20` (`L763`).
   - `MatchShareModal.tsx`: Spectator `sky-500`/`sky-600`, Co-Scorer `indigo-500`/`indigo-600`.
   - `parent-approval/page.tsx`: `violet-400` header (`L71`), `emerald-500` switches (`L60`), `blue-600` primary CTA (`L129`).
   - `claim-match/page.tsx`: `indigo-400` header (`L60`), `from-indigo-600 to-blue-600` CTA (`L99`).
   - `OnboardingWizard.tsx`: `blue-500`/`blue-600` Next (`L627`), `emerald-600` Finish (`L636`).
2. **Card Surface & Border Radius Drift:**
   - Almost no component uses `CONVENTIONS.md`'s `bg-slate-800/50 border-slate-700/50`. Pages split between `bg-slate-900 rounded-2xl border-slate-800` (`page.tsx:10`, `ScoringInterface.tsx:314`, `parent-approval/page.tsx:93`), `bg-slate-900 rounded-3xl border-slate-800` (`gametime/page.tsx:75`, `profile/page.tsx:125`, `data/page.tsx:4`, `learn/page.tsx:4`, `claim-match/page.tsx:58`, `dashboard/match/[matchId]/page.tsx:71`, `GuestMatchTransferUI.tsx:81`), and `bg-slate-900/70 rounded-2xl border-slate-800/60` (`profile/page.tsx:204`).
3. **Invalid / Unconfigured Tailwind Utilities:**
   - `ScoringInterface.tsx:710,755,1275` uses `hover:bg-slate-750` and `PlayByPlayTimeline.tsx:189` uses `hover:bg-slate-850` — neither `slate-750` nor `slate-850` exists in Tailwind v4 defaults or `globals.css`, so hover states silently no-op.
   - `Navigation.tsx:106` uses `pb-safe`, which is not defined in `globals.css` or Tailwind v4 defaults (missing iOS safe-area inset).
4. **Font & Root CSS Mismatch:**
   - `globals.css:11-26` sets `--font-geist-sans`, `Arial, Helvetica, sans-serif`, and `--background: #0a0a0a` (dark) / `#ffffff` (light), whereas `layout.tsx:2,7,21` applies `Inter` and `bg-slate-950` (`#020617`).

---

## 3. Broken / Dead UI Flows, Bugs & Missing States

### A. Dead Buttons & Incomplete Pages
- **`src/app/page.tsx:15, 23, 31`:** `"Start Lesson"`, `"Play Challenge"`, and `"View Recap"` `<button>` elements have no `onClick` or `<Link>` — dead clicks.
- **`src/components/AIAssistantButton.tsx:7-12`:** Floating `<button>` has no `onClick` handler or modal/drawer.
- **`src/app/data/page.tsx` & `src/app/learn/page.tsx`:** Static `"coming in Phase 2"` / `"coming in Phase 3"` placeholder cards.
- **`src/components/gametime/ScoringInterface.tsx:750, 1080-1084`:** `MatchCompletionModal` `"Save & View Recap"` calls `resetMatch()` (`// Future: navigate to /recap/:matchId`), erasing the finished match view and dropping the user into a blank `MatchSetupForm` with no recap screen.
- **`src/app/claim-match/page.tsx:34`:** Redirects to `router.push("/dashboard")`, which **404s** (only `src/app/dashboard/match/[matchId]/page.tsx` exists).
- **`src/app/dashboard/match/[matchId]/page.tsx:18-26, 82, 90`:** Hardcoded mock data (`"Roger"` vs `"Rafa"`) and broken point math (`matchData.score.playerPoints * 15` renders `3 * 15 = 45` instead of `40`).
- **`src/components/gametime/GuestMatchTransferUI.tsx:26-39, 103, 111`:** Generates a client-only random code without uploading match data; text instructs `courtedge.app/claim` while QR encodes `${baseUrl}/claim-match`.

### B. Logic / UI Bugs & State Gaps
- **Flag String Mismatch (`PlayByPlayTimeline.tsx:265-266` & `FlaggedPointsSummary.tsx:154-170`):** `PressurePrompt.tsx:56` writes `"SYSTEM_DETECTED"` and `CriticalPointFlags.tsx:30` writes `"WORTH_REVIEWING"`, but `PlayByPlayTimeline.tsx:265-266` checks `"WORTH REVIEWING"` and `"SYSTEM DETECTED"` (spaces instead of underscores), breaking badge colors. `FlaggedPointsSummary.tsx:55` counts `"SYSTEM_DETECTED"` under `critical` but omits its badge in the log list (`L154-170`).
- **Timeline Cross-Game Interleaving (`PlayByPlayTimeline.tsx:171`):** `timeline.sort((a, b) => b.pointNumber - a.pointNumber)` sorts solely by per-game `pointNumber` (`matchStore.ts:572`), mixing Game 1, Game 2, and Game 3 points together.
- **NotesLog Hardcoded Context (`NotesLog.tsx:64-73`):** `GAME` and `POINT` notes from `db.notes` render with hardcoded `gameNumber: 1, pointNumber: 1, winner: "PLAYER"`.
- **Unreachable / Conflicted Suspended Match Chooser (`gametime/page.tsx:68-125` vs `matchStore.ts:1284-1302`):** `recoverActiveMatch()` auto-resumes any `SUSPENDED` match with >0 points (`phase = 'PLAYING'`) or falls straight to `phase = 'SETUP'` when none exist, bypassing `gametime/page.tsx`'s `"Start New Match"` + `"Suspended Matches"` landing card (`L73-124`).
- **Parent Approval Dead Ends & Unsafe Defaults (`parent-approval/page.tsx`):**
  - `L29-38`: If `!profile || !profile.isMinor` (e.g., parent opening the link on their own device without `localStorage`), the page stays on an infinite skeleton pulse forever with no message/explanation.
  - `L14-19` & `OnboardingWizard.tsx:232-237`: All 4 minor permissions (`publicNameDisplay`, `matchDataSharing`, `locationProcessing`, `recruitingDiscoverability`) default to `true`.
  - `L81-90`: Once `isApproved` is `true`, the permission toggles disappear completely — parents cannot revoke or edit settings later.
- **Unenforced Token Check & Layout Leakage (`live-score/[matchId]/page.tsx` & `live-view/[matchId]/page.tsx`):**
  - `live-score/[matchId]/page.tsx:24`: `if (!token || token.length > 0)` authorizes even when `?token=` is missing! Also mixes `bg-emerald-500/10` banner with `text-indigo-400` text (`L66-69`).
  - Both routes inherit `Navigation` sidebar/bottom nav and `AIAssistantButton` from `layout.tsx:22-26`, exposing the player's full app shell to spectators and co-scorers.
- **Redundant / Misleading Sync Indicators:** `Navigation.tsx:41` shows `"Online"` (`"Connected — data syncing"`) even though no cloud sync backend exists (ADR-003), alongside `SyncIndicator.tsx` (which simulates sync via `setTimeout(..., 200)` at `matchStore.ts:1244`).
- **Accessibility Gaps:**
  - Clickable non-semantic `<div>`/`<li>` elements (`PlayByPlayTimeline.tsx:222`, `NotesLog.tsx:118,168`, `GlobalCitySearch.tsx:165`).
  - Icon-only buttons relying on `title` without `aria-label` (`ScoringInterface.tsx:372,1178,1190,1248,1447,1481`, `PressurePrompt.tsx:62`, `FinishMatchModal.tsx:31`, `NotesPanel.tsx:158`, `MatchShareModal.tsx:65,152,215`, `MatchShareQR.tsx:53`, `OnboardingWizard.tsx:294`, `GlobalCitySearch.tsx:146`).
  - No `aria-live="polite"` on `ScoreDisplay` (`ScoringInterface.tsx:305-350`), and zero `motion-reduce:` variants on `animate-bounce`/`animate-pulse`/`animate-spin` animations (`L364,448,1322`, `SyncIndicator.tsx:87`, `Navigation.tsx:52`).

---

## 4. PRD Alignment & Usability Critique

### Where Current UI Succeeds
- **Real Tennis Rule Fidelity:** `PressurePrompt`, `TiebreakBadge`, `CourtSideIndicator`, `NoAdIndicator`, `ChangeEndsBanner` (Standard/Coman/Manual), and `FinishMatchModal` (Forfeit/Cancel) reflect authentic match situations.
- **Resilient Local-First Courtside Foundations:** Screen Wake Lock (`ScoringInterface.tsx:909-949`), Android haptics (`haptics.ts`), offline Dexie writes, and `BroadcastChannel` co-scorer approval guardrails (`L1259-1352`).
- **Smart Voice + Quick-Tag Note UX:** `PointNoteInput` (`ScoringInterface.tsx:22-277`) unifies Web Speech API tennis vocabulary normalization with keyboard typing and 1-tap `#tag` pills without aborting mic capture on focus.

### Where PRD Specs Fall Short / Create Friction
1. **No Sub-2s Quick Score + Forgiving Skip UX:** Mandatory classification (`POINT_DETAIL`) and mandatory 9-button shot selection on Winners (`SHOT_DETAIL`), plus placing notes/flags above classification buttons, slow down fast changeovers and casual/parent scoring.
2. **Missing "Spotify Wrapped" Post-Match Recap:** Both `page.tsx:31` and `ScoringInterface.tsx:750` promise `"View Recap"`, yet finished matches terminate in a plain `ScoreDisplay` + `FlaggedPointsSummary` + `NotesLog` and reset to `MatchSetupForm`.
3. **Disconnected Home Hub (`src/app/page.tsx`):** Hardcoded static copy with dead buttons instead of dynamically surfacing the player's `profileStore` goal, recent Dexie matches, or a 1-tap `"Start / Resume Match"` entry point.
4. **No Mobile Courtside vs. Web Deep-Dive Separation:** `layout.tsx` forces the desktop sidebar/mobile bottom bar and floating `AIAssistantButton` onto live scoring and spectator/co-scorer links, instead of offering a clean, thumb-anchored courtside cockpit on mobile and rich multi-column analytics on Web.
5. **Minor Privacy & Offline Onboarding Gaps:** `OnboardingWizard` requires online Nominatim city lookup (failing offline), has no `"Skip"` option, and defaults all junior permissions to `true` without post-approval editing.

---

## Recommended Priority Fix Order (Design Spec -> Implementation)
1. **Unify Design Tokens in `globals.css` + `.courtedge/CONVENTIONS.md`** (pick one primary brand/action ramp, fix `slate-750`/`850` & `pb-safe`, boost outdoor contrast & `tabular-nums` on `ScoreDisplay`, replace 8px server dot with high-contrast pill/icon).
2. **Refactor `/gametime` Ergonomics (`ScoringInterface.tsx` + `MatchSetupForm.tsx`):**
   - Pre-fill `playerName` from `profileStore` + add 1-tap `"Quick Start"`;
   - Add `"Quick Score (1-Tap)"` toggle + `"Skip"` on `POINT_DETAIL`/`SHOT_DETAIL`, move `CLASSIFICATIONS` above optional notes/flags, anchor primary scoring buttons in the bottom thumb zone, hide `AIAssistantButton` during active scoring, and bring all buttons to `>=44px`.
3. **Eliminate Dead UI & Fix Broken Flows:** Wire or remove dead buttons on `page.tsx` & `AIAssistantButton`, build `/recap/[matchId]` (or wire `"Save & View Recap"` to match detail), fix `/claim-match` redirect and `PlayByPlayTimeline` sorting/flag badges, and isolate `/live-view` & `/live-score` from the player shell/nav.
4. **Harden Junior Privacy UX & Offline Onboarding:** Default minor `ParentPermissions` to `false` (opt-in), allow editing after approval, handle missing local profile on `/parent-approval`, and make `GlobalCitySearch` optional/manual fallback when offline.

