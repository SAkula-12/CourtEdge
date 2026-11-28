# Recovered Antigravity report

- Baseline checkout: `5071aa5`
- Parent conversation: `3ee7812e-0818-426c-a40f-4f2b121846fa`
- Specialist conversation: `af5d2c1a-1980-4ca8-9a27-f8c2451061a4`
- Saved message: `e9e874c1-1244-4d26-b999-3a17e0ebb89f.json`
- Saved timestamp: `2026-11-27T22:01:26.404156100Z`

Historical specialist output. Assertions, citations, and proposals retain their original status. See the [archive index](README.md) for corroboration and outstanding work.

---

# CourtEdge Read-Only QA, Code Health & Bug Audit

**Scope:** Read-only inspection of `c:\Users\akula\CourtEdge` (`src/app/`, `src/components/`, `src/hooks/`, `src/stores/`, `src/lib/`). No files were modified and `npm.cmd install` was not run.

---

## 1. Static Analysis Baseline (`tsc` & ESLint)

- **TypeScript (`npx.cmd tsc --noEmit`):** **PASS** — Exit code `0`, **0 errors** (`strict: true` in `tsconfig.json`). Note: plain `npx` fails under default Windows PowerShell execution policy (`npx.ps1` blocked); `npx.cmd` succeeds.
- **ESLint (`npm.cmd run lint`):** **FAIL** — Exit code `1`, **50 problems (35 errors, 15 warnings)** across **16 files**.

### 1a. Diagnostic Breakdown by Rule

| Rule | Errors | Warnings | Root Cause & Severity |
| --- | ---: | ---: | --- |
| `react-hooks/set-state-in-effect` | 14 | 0 | **MAJOR (React 19 / React Compiler lint):** Calling `setState` synchronously inside `useEffect` (hydration `setMounted(true)`, resetting step/state on prop/store change, triggering `loadTimeline()` / `setIsSupported(true)`). Causes cascading double-renders and blocks React Compiler optimization. Prefer `useSyncExternalStore`, event-handler state updates, derived values, or `key`-based resets. |
| `@typescript-eslint/no-explicit-any` | 12 | 0 | **MAJOR (Type Safety):** Untyped Web Speech API shims, Nominatim API payloads, error catches, mock match state, and `Toggle` props bypass `strict: true`. Can mask runtime property mismatches (e.g., `err.message` when non-`Error` is thrown). |
| `react/no-unescaped-entities` | 5 | 0 | **MINOR (JSX Hygiene):** Raw `'` and `"` inside JSX text nodes (`today's`, `yesterday's`, `player's`, `"{interimText}"`). |
| `react-hooks/static-components` | 4 | 0 | **CRITICAL (React 19 Bug):** `Toggle` component is defined *inside* `ParentApprovalPage` render (`src/app/parent-approval/page.tsx:51`), causing unmount/remount + loss of DOM/focus state on every render. |
| `@typescript-eslint/no-unused-vars` | 0 | 12 | **MINOR (Dead Code):** Unused icon/type imports (`useRouter`, `Wifi`, `WifiOff`, `DBPoint`, `DBGame`, `MessageSquare`, `ArrowRight`, `ChevronDown`), unused props/vars (`matchId`, `setup`), and unused `catch (error)` bindings. |
| `react-hooks/exhaustive-deps` | 0 | 3 | **MAJOR (`OnboardingWizard`) / MINOR (`useLiveMatch`):** `OnboardingWizard.tsx:202` omits `location`, `isMinor`, `parentEmail` from `canProceed` `useCallback` (stale-closure risk). `useLiveMatch.ts:78,99` include unnecessary `matchId` in `useCallback` deps. |

### 1b. Diagnostic Breakdown by File

1. **`src/components/gametime/ScoringInterface.tsx`** — **10 errors, 3 warnings**
   - `@typescript-eslint/no-explicit-any` (5E): `77:33`, `90:27`, `101:30`, `126:29` (untyped Web Speech API ref/events), `922:21` (`catch (err: any)`).
   - `react-hooks/set-state-in-effect` (3E): `83:5` (`setNoteText` syncing from `pendingPointNote`), `95:7` (`setIsSupported(true)` in effect), `478:5` (`DecisionModal` `setStep('CHOICE')` / `setCustomPoints` on `pendingDecision`).
   - `react/no-unescaped-entities` (2E): `270:90`, `270:104` (`"{interimText}"`).
   - `@typescript-eslint/no-unused-vars` (3W): `7:31` (`ArrowRight`), `7:130` (`ChevronDown`), `470:9` (`setup`).
2. **`src/app/parent-approval/page.tsx`** — **6 errors, 0 warnings**
   - `react-hooks/set-state-in-effect` (1E): `22:5` (`setMounted(true)`, `setIsApproved`, `setPermissions` inside `useEffect`).
   - `@typescript-eslint/no-explicit-any` (1E): `51:62` (`Toggle` props).
   - `react-hooks/static-components` (4E): `100:16`, `106:16`, `112:16`, `118:16` (`Toggle` declared inside `ParentApprovalPage` render at `51:18`).
3. **`src/components/profile/GlobalCitySearch.tsx`** — **3 errors, 0 warnings**
   - `@typescript-eslint/no-explicit-any` (2E): `15:42` (`results`), `62:31` (`handleSelect` item).
   - `react-hooks/set-state-in-effect` (1E): `35:7` (`setResults([])` / `setIsLoading(false)` in effect).
4. **`src/hooks/useLiveMatch.ts`** — **3 errors, 2 warnings**
   - `@typescript-eslint/no-explicit-any` (2E): `11:14` (`matchData`), `63:70` (`mutationData`).
   - `react-hooks/set-state-in-effect` (1E): `30:5` (`setState(...status: 'connecting')`).
   - `react-hooks/exhaustive-deps` (2W): `78:6`, `99:6` (unnecessary `matchId` in `useCallback`).
5. **`src/components/Navigation.tsx`** — **2 errors, 2 warnings**
   - `react-hooks/set-state-in-effect` (2E): `15:5` (`OfflineSyncIndicator`), `139:5` (`MobileOfflineBar`).
   - `@typescript-eslint/no-unused-vars` (2W): `6:72` (`Wifi`), `6:78` (`WifiOff`).
6. **`src/app/dashboard/match/[matchId]/page.tsx`** — **2 errors, 0 warnings**
   - `@typescript-eslint/no-explicit-any` (1E): `11:46` (`matchData`).
   - `react-hooks/set-state-in-effect` (1E): `17:5` (`setIsConnecting(true)`).
7. **`src/app/profile/page.tsx`** — **2 errors, 0 warnings**
   - `react-hooks/set-state-in-effect` (2E): `96:19` (`setMounted(true)`), `101:7` (`setShowWizard(true)`).
8. **`src/app/page.tsx`** — **2 errors, 0 warnings**
   - `react/no-unescaped-entities` (2E): `20:82` (`today's`), `29:89` (`yesterday's`).
9. **`src/components/gametime/GuestMatchTransferUI.tsx`** — **1 error, 2 warnings**
   - `react/no-unescaped-entities` (1E): `88:108` (`player's`).
   - `@typescript-eslint/no-unused-vars` (2W): `17:40` (`matchId`), `66:14` (`error`).
10. **`src/components/gametime/NotesPanel.tsx`** — **1 error, 1 warning**
    - `react-hooks/set-state-in-effect` (1E): `52:7` (`setCurrentText(combined.trim())`).
    - `@typescript-eslint/no-unused-vars` (1W): `7:3` (`MessageSquare`).
11. **`src/components/gametime/PlayByPlayTimeline.tsx`** — **1 error, 1 warning**
    - `react-hooks/set-state-in-effect` (1E): `179:5` (`loadTimeline()`).
    - `@typescript-eslint/no-unused-vars` (1W): `5:23` (`DBGame`).
12. **`src/app/claim-match/page.tsx`** — **1 error, 0 warnings**
    - `@typescript-eslint/no-explicit-any` (1E): `36:19` (`catch (err: any)`).
13. **`src/hooks/useSpeechToText.ts`** — **1 error, 0 warnings**
    - `react-hooks/set-state-in-effect` (1E): `103:7` (`setIsSupported(true)`).
14. **`src/app/live-score/[matchId]/page.tsx`** — **0 errors, 2 warnings**
    - `@typescript-eslint/no-unused-vars` (2W): `4:10` (`useRouter`), `29:16` (`error`).
15. **`src/components/gametime/NotesLog.tsx`** — **0 errors, 1 warning**
    - `@typescript-eslint/no-unused-vars` (1W): `4:19` (`DBPoint`).
16. **`src/components/profile/OnboardingWizard.tsx`** — **0 errors, 1 warning**
    - `react-hooks/exhaustive-deps` (1W): `202:6` (missing `isMinor`, `location`, `parentEmail`).

---

## 2. Functional Bugs, React 19 Anti-Patterns, Runtime Risks, A11y & Mobile Audit

### 2a. Concrete Functional & Scoring State Bugs (CRITICAL / MAJOR)
1. **[CRITICAL] Broken Co-Scorer Auth Logic (`src/app/live-score/[matchId]/page.tsx:24-28`):**
   `if (!token || token.length > 0) { setIsAuthorized(true); } else { setIsAuthorized(false); }` — tautologically `true` for every string (`null`, `""`, or non-empty). Any visitor without a token is authorized as `CO_SCORER`.
2. **[CRITICAL] Claim Redirects to Non-Existent 404 Route (`src/app/claim-match/page.tsx:34`):**
   `router.push("/dashboard")` navigates to `/dashboard`, which does not exist (only `src/app/dashboard/match/[matchId]/page.tsx` exists). Also `GuestMatchTransferUI.tsx:111` displays `courtedge.app/claim` while its QR points to `/claim-match` (`line 75`).
3. **[CRITICAL] Tiebreak Decision Modals Corrupt `undoLastPoint` & Trigger at 5–5 (`src/stores/matchStore.ts:717-739, 834-854, 914-1002, 1054-1108`):**
   - `resolveSetTiebreakDecision` / `resolveMatchTiebreakDecision` write a new `DBGame` (and `DBSet` for match tiebreak) *after* `confirmPoint` already pushed `undoSnapshot` without `createdGameId` / `createdSetId`. Clicking **Undo Last Point** afterward restores the previous `currentGameId`/`currentSetId` and leaves orphaned game/set rows in Dexie.
   - `confirmPoint` (`line 717`) triggers `SET_TIEBREAK` when `pg === og && (pg === targetGames - 1 || pg === targetGames)` — prompting for a set tiebreak at **5–5** in standard 6-game sets (and again at 6–6 if declined).
   - `detectPressureContext` (`lines 325-326`) hardcodes `>= 5` games instead of `>= targetGames - 1`, firing false `SET_POINT`/`MATCH_POINT` banners at `5–4` in 8-game pro sets and missing them at `3–2` in 4-game short sets.
4. **[MAJOR] `recoverActiveMatch` Corrupts Active Tab Matches & Tiebreak State (`src/stores/matchStore.ts:1268-1277, 1384-1388, 1405-1406, 1474`):**
   - Lines `1269-1277`: Marks *any* `IN_PROGRESS` match with `0` points in Dexie as `ABANDONED`, even if opened in another tab (`live-view` / `live-score`) before point 1 is logged.
   - Lines `1385-1388`: Infers `isMatchTiebreak` solely from `setup.thirdSetFormat === '10-point-match-tiebreak' && activeSet.setNumber === 3`, ignoring `activeSet.tiebreak` when the user overrode via `DecisionModal`.
   - Lines `1405-1406`: Replay for `no-ad` scoring omits `isDeuce = true` at `3–3`, diverging from live `confirmPoint` (`lines 626-628`).
   - `finishMatch('PLAYER_FORFEIT' | 'OPPONENT_FORFEIT')` (`lines 1127-1131`) updates `playerSets`/`opponentSets` in Zustand memory only without persisting set winner to Dexie.
5. **[MAJOR] `BroadcastChannel` Sync Gaps (`src/components/gametime/ScoringInterface.tsx:956-1029`):**
   - `live-view/[matchId]/page.tsx:56` and `CO_SCORER` (`ScoringInterface.tsx:1030`) send `{ type: 'REQUEST_STATE' }` on mount, but `PRIMARY`'s `bc.onmessage` (`lines 1004-1023`) **never handles `REQUEST_STATE`**. Late-joining tabs stay blank/stale until the next point is scored.
   - `OBSERVER_CONFIRM_POINT` (`lines 1007-1013`) mutates `PRIMARY`'s `pendingPointWinner`/`pendingPointNote`/`pendingPointFlags`, clobbering any in-progress point entry on the Primary device.
6. **[MAJOR] Timeline & Notes Display Bugs:**
   - `src/components/gametime/PlayByPlayTimeline.tsx:171`: `timeline.sort((a, b) => b.pointNumber - a.pointNumber)` sorts only by per-game `pointNumber` (which resets to `1` every game), interleaving points across sets/games. Also `lines 265-266` check `"WORTH REVIEWING"` / `"SYSTEM DETECTED"` with spaces instead of enum values `WORTH_REVIEWING` / `SYSTEM_DETECTED`.
   - `src/components/gametime/NotesLog.tsx:65-73`: `POINT`/`GAME` rows from `db.notes` hardcode `gameNumber: 1, pointNumber: 1` instead of resolving `scopeRefId`.
   - `src/components/gametime/SyncIndicator.tsx:53-60`: Early `return` inside `if (prevUnsyncedRef.current > 0 && unsyncedCount === 0 && isOnline)` skips updating `prevUnsyncedRef.current = unsyncedCount`, causing false `"All matches synced!"` banners on subsequent offline→online transitions.
7. **[MAJOR] Onboarding & Junior Approval Logic Bugs:**
   - `src/components/profile/OnboardingWizard.tsx:196`: `canProceed` passes Step 3 when `primaryGoal === '__custom__'` even if `customGoal.trim() === ''`.
   - `src/components/profile/OnboardingWizard.tsx:229-256`: Editing an existing minor's profile resets `parentConsent.status` back to `'PENDING'` and overwrites all `permissions` to `true`, erasing prior parental approval/restrictions.
   - `src/components/profile/OnboardingWizard.tsx:411`: `error={!location && location !== undefined}` is permanently `false`.
   - `src/app/parent-approval/page.tsx:29-38`: Adult users or users without a profile see an infinite pulsing skeleton (`animate-pulse`) with no explanation or redirect.
8. **[MAJOR] Dead / Non-Functional Surfaces & Unwanted Global Chrome:**
   - `src/app/page.tsx:15,23,31`: `"Start Lesson"`, `"Play Challenge"`, `"View Recap"` buttons have no `onClick`/`Link`.
   - `src/components/AIAssistantButton.tsx:7-12`: Floating button has no `onClick` handler or drawer.
   - `src/app/data/page.tsx` and `src/app/learn/page.tsx`: Phase 2/3 stubs only (`src/app/PHASE_1B_SPEC.md` is `0` bytes).
   - `src/app/layout.tsx:22-26`: Renders player `Navigation` (`md:ml-64`) and `AIAssistantButton` on spectator/co-scorer routes (`/live-view/*`, `/live-score/*`).
   - `src/hooks/useSpeechToText.ts:124-127` & `ScoringInterface.tsx:126-128`: `onerror` never resets `isListening` / `shouldListenRef` on fatal errors (`not-allowed`, `audio-capture`).

### 2b. Hydration Mismatches & React 19 Anti-Patterns
- **Hydration hazards:**
  - `src/components/share/MatchShareQR.tsx:16-17`: `typeof window !== 'undefined' ? window.location.origin : ''` evaluates `""` on SSR and `origin` on client, mismatching the rendered `<QRCode>` SVG and URL text on initial mount (`MatchShareModal.tsx:27` and `GuestMatchTransferUI.tsx:74` share the pattern but are currently gated behind user interaction).
  - `src/stores/matchStore.ts:412`: `isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true` can mismatch SSR if `SyncIndicator` renders while offline.
  - `src/app/layout.tsx:20` masks root mismatches with `suppressHydrationWarning`.
- **React 19 anti-patterns:** 14 `react-hooks/set-state-in-effect` violations and `Toggle` defined inside render (`parent-approval/page.tsx:51`).
- **Next.js App Router `useSearchParams`:** `src/app/live-score/[matchId]/page.tsx:12` and `src/app/live-view/[matchId]/page.tsx:14` call `useSearchParams()` directly in client page components without a `<Suspense>` boundary.

### 2c. Runtime Error Risks (Error Boundaries, Dexie, SSR/Browser APIs)
- **Zero Error Boundaries:** No `error.tsx`, `global-error.tsx`, or `not-found.tsx` exists in `src/app/`.
- **Unhandled Dexie / IndexedDB Failures:** All Dexie writes/deletes in `matchStore.ts` (`confirmSetup`, `confirmPoint`, `undoLastPoint`, `finishMatch`, `suspendMatch`, `saveGameNote`, `saveMatchNote`, `resolveSetTiebreakDecision`, `resolveMatchTiebreakDecision`) and `gametime/page.tsx:46` (`handleResumeMatch`) lack `try/catch`. Private browsing blocks or `QuotaExceededError` cause unhandled promise rejections and silent scoring loss. (`gametime/page.tsx:19` uses `.finally()` without `.catch()`.)
- **Unhandled `localStorage` Failures:** `src/stores/profileStore.ts:63` passes raw `localStorage` to `createJSONStorage` without a safe wrapper for blocked storage / `QuotaExceededError`.
- **`crypto.randomUUID()` Without Fallback:** Called directly in `matchStore.ts:190`, `ScoringInterface.tsx:827`, and `OnboardingWizard.tsx:241`. Throws `TypeError` in non-HTTPS LAN contexts (e.g., `http://192.168.x.x:3000` mobile testing).
- **Unmounted Async Updates / Timers:** `NotesPanel.tsx:107`, `MatchShareModal.tsx:37,40`, `MatchShareQR.tsx:23`, `claim-match/page.tsx:33` have `setTimeout`s without unmount cleanup; `GlobalCitySearch.tsx:43-56` lacks `AbortController` cleanup.

### 2d. Accessibility Defects
- **Unlabeled icon-only buttons:** Missing `aria-label`/`title` on `OnboardingWizard.tsx:294` (`X`), `FinishMatchModal.tsx:31` (`X`), `PressurePrompt.tsx:62` (`X`), `MatchShareQR.tsx:53` (copy), `ScoringInterface.tsx:1447,1481` (`Undo2`).
- **Non-semantic clickable containers (no keyboard access):** `NotesLog.tsx:118,168` (`div onClick`), `PlayByPlayTimeline.tsx:222` (`div onClick`), `GlobalCitySearch.tsx:165` (`li onClick`).
- **Modal ARIA gaps:** All modals (`OnboardingWizard`, `FinishMatchModal`, `MatchShareModal`, `DecisionModal`, `MatchCompletionModal`, `ScoringInterface` approval modals) lack `role="dialog"`, `aria-modal="true"`, focus trap, and `Escape` key dismissal.
- **Unassociated labels & hidden checkbox:** `parent-approval/page.tsx:59` (`sr-only` checkbox has no `focus-visible` indicator or `aria-label`); `MatchSetupForm.tsx`, `claim-match/page.tsx`, and `OnboardingWizard.tsx` lack `htmlFor`/`id` label associations.
- **Low contrast:** `text-slate-600` on `bg-slate-900` (`MatchSetupForm.tsx:221,240,250,270`, `profile/page.tsx:348,431`) falls below WCAG AA 4.5:1.

### 2e. Mobile Viewport (`375px`) Overflow & Layout Hazards
- `ScoringInterface.tsx:1170-1229`: Top bar (`Live Scoring` + `TiebreakBadge` + `Share` + `Suspend` + `Game Done` + `SyncIndicator`) lacks `flex-wrap` and overflows horizontally at `375px` when tiebreak/offline badges are active.
- `GuestMatchTransferUI.tsx:107,131`: Claim code (`text-4xl tracking-[0.2em]`) inside nested `p-8` + `p-6` and the `flex gap-2` email input (missing `min-w-0`) + `px-6` button risk horizontal overflow at `375px`.
- `MatchSetupForm.tsx:83,132`: `grid-cols-4 gap-2` squeezes `"Best of 3"` / `"Best of 5"` into ~75px columns at `375px`.
- `Navigation.tsx:106` & `layout.tsx:23`: `pb-safe` is not defined in `globals.css` (no-op on iOS home indicator), and when `MobileOfflineBar` renders above the `h-16` bottom nav, fixed bottom chrome exceeds `pb-20` (`80px`), overlapping bottom page content. `AIAssistantButton` (`bottom-20 right-4`) also overlaps bottom-right controls on mobile.

---

## 3. Testability & Testing Infrastructure Audit

### 3a. Current Verification & CI Gaps (Verified Absent)
- **`package.json`:** Only `dev`, `build`, `start`, `lint` scripts exist. Zero test dependencies (`vitest`, `jest`, `@testing-library/react`, `playwright`, `cypress`, `fake-indexeddb`) are installed.
- **Repository:** Zero `*.test.*` / `*.spec.*` files in `src/` (42 source files total) and no `.github/workflows/` directory (`NO_GITHUB_DIR`).
- **High-Risk Architectural Bottleneck (`src/stores/matchStore.ts`, 1,528 lines):** Pure tennis scoring rules, tiebreak/pressure calculations, undo snapshot construction, Dexie persistence (`db.*`), `BroadcastChannel`, and `crypto.randomUUID()` are tightly coupled inside Zustand actions. This blocks fast pure-JS unit testing and safe refactoring of `matchStore.ts` and `ScoringInterface.tsx` (1,512 lines).

### 3b. Prioritized Test Pyramid Aligned with Roadmap

1. **Layer 1 — Unit Tests (`Vitest`, Pure Functions & Store Logic) — *Immediate Priority (Pre-Phase 2)***
   - *Prerequisite refactor:* Extract pure scoring reducer (`applyPoint`, `computePressureContext`, `parseTargetGames`, `shouldChangeEnds`, `tiebreakServerForPoint`) from `matchStore.ts` and inject/mock `db` via `fake-indexeddb`.
   - *Targets:* All tennis invariants in `matchStore.ts`: `ad` vs `no-ad` deuce, 7-pt & 10-pt tiebreaks, `standard` vs `coman` vs `manual` changeovers, `5-5`/`6-6` tiebreak decisions, `undoLastPoint` across game/set/match boundaries and after `DecisionModal`, `recoverActiveMatch` replay parity, `getSetsToWin` / `parseTargetGames` custom formats, `useSpeechToText` `TENNIS_VOCAB` processing.
2. **Layer 2 — Component & Integration Tests (`Vitest` + `@testing-library/react` + `fake-indexeddb`) — *Phase 1b Hardening & Phase 2*
   - *Targets:* `MatchSetupForm` -> `ScoringInterface` point/shot/note/flag flow, `PlayByPlayTimeline` multi-set/multi-game ordering, `NotesLog` & `FlaggedPointsSummary` Dexie queries, `OnboardingWizard` step validation + minor consent preservation, `ParentApprovalPage` consent state, and Phase 2 `src/app/data/**` analytics aggregation queries.
3. **Layer 3 — API & Contract Tests (`Vitest` Route Handler Tests) — *Pre-Cloud / Security Hardening*
   - *Targets:* `/api/share/teaser` validation, rate/dedup enforcement, no-PII logging; future auth/token validation for `/live-score/[matchId]` and `/claim-match`.
4. **Layer 4 — E2E & Mobile Viewport Smoke Tests (`Playwright`) — *Pre-Phase 2 / CI Gate*
   - *Targets:* Offline reload match recovery (`IndexedDB` persistence across page reload), `375x812` mobile viewport overflow assertions (`scrollWidth <= innerWidth`) on `/gametime`, `/profile`, `/claim-match`, `/live-view/[matchId]`, and Phase 2/3 critical user journeys (`/data`, `/learn`).
5. **CI Pipeline (`.github/workflows/ci.yml`) — *Immediate Setup*
   - Gate PRs on `npx tsc --noEmit`, `npm.cmd run lint` (ratcheted to 0 new errors, then 0 total), `vitest run`, `npx next build --webpack`, and Playwright smoke suite.
