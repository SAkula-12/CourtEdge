# Recovered Antigravity report

- Baseline checkout: `5071aa5`
- Parent conversation: `3ee7812e-0818-426c-a40f-4f2b121846fa`
- Specialist conversation: `9717bae9-0a9e-49fe-b86e-76282569b956`
- Saved message: `01f0a9b3-84b7-4301-aab8-1a307ff0ea3a.json`
- Saved timestamp: `2026-11-27T22:03:00.792220100Z`

Historical specialist output. Assertions, citations, and proposals retain their original status. See the [archive index](README.md) for corroboration and outstanding work.

---

# CourtEdge Technical Architecture & Scalability Audit Report (Read-Only)

**Scope:** Full read-only audit of `c:\Users\akula\CourtEdge` against `Tennis App PRD.pdf` (Sections 7, 10, 13, 14, 19, 46, 51, 58, 59, 67), respecting ADR-001 (Computer Vision Sections 55–56 indefinitely locked).  
**Environment Checks Observed (Zero Files Modified):**
- `.\node_modules\.bin\tsc.cmd --noEmit --incremental false` → **PASS** (exit code 0, 0 errors).
- `npm.cmd run lint` → **FAIL** (exit code 1; **50 problems: 35 errors, 15 warnings**, e.g. `react-hooks/set-state-in-effect`, `@typescript-eslint/no-explicit-any`, `react/no-unescaped-entities`).
- `git status --short` → clean (0 modifications).

---

## Executive Architectural Verdict

CourtEdge currently has a **capable local single-device scoring UI/engine** (`src/stores/matchStore.ts` + `src/lib/db.ts` + `src/components/gametime/ScoringInterface.tsx`) and a **local-only profile onboarding wizard** (`src/stores/profileStore.ts`), **but lacks a real backend, auth/RBAC, cross-device realtime sync, offline Service Worker shell caching, and Phase 2–4 persistence/analytics/AI plumbing.**

Critically, multiple routes and UI components (`/live-view/[matchId]`, `/live-score/[matchId]`, `/claim-match`, `/dashboard/match/[matchId]`, `/api/share/teaser`, `/parent-approval`, `SyncIndicator.tsx`) **simulate cloud collaboration, sync, or parental verification** using `BroadcastChannel`, `setTimeout`, volatile in-memory structures, or client-only `localStorage`.

---

## 1. Implemented vs. Missing vs. Half-Baked Surfaces (Route & Component Audit)

### Route-by-Route Verification (`src/app/**`)

| Route | File | Status | Verified Behavior & Architectural Gaps vs. PRD |
| --- | --- | --- | --- |
| `/` | `src/app/page.tsx` | **Half-Baked** | Static Server Component. Greeting hardcodes `"Hello, Player."` (`line 5`). All 3 action buttons (`"Start Lesson"`, `"Play Challenge"`, `"View Recap"` at `lines 15, 23, 31`) have no `onClick` handlers or `<Link>` navigation. |
| `/gametime` | `src/app/gametime/page.tsx` | **Implemented (Local Only, Bugs Found)** | Hydrates `IN_PROGRESS` / `SUSPENDED` matches via `recoverActiveMatch()` (`line 19`) and `db.matches.where('status').equals('SUSPENDED')` (`line 35`). Works offline in an already-loaded tab, **but** suffers mid-set recovery data loss, fake sync (`syncPendingMatches`), and missing forgiving point skip (details in Sections 2 & 3). |
| `/profile` | `src/app/profile/page.tsx` | **Implemented (Client-Only)** | Reads `useProfileStore` from `localStorage`. Hardcodes goal progress bar `style={{ width: '15%' }}` (`line 284`). `OnboardingWizard.tsx:242` hardcodes `userId: 'local-user'`. `GlobalCitySearch.tsx:43, 90` calls `nominatim.openstreetmap.org` directly from browser (breaks offline during Step 1 onboarding). |
| `/parent-approval` | `src/app/parent-approval/page.tsx` | **Half-Baked / Insecure** | Mutates `profileStore` directly in local browser `localStorage` (`lines 40-49`). Zero email workflow, zero parent auth/PIN/signed token, and all 4 `ParentPermissions` default to `true` (`lines 14-19`; `OnboardingWizard.tsx:232-237`), violating PRD Sections 48/49/60 (*"No junior player's private data should be public by default"*). |
| `/live-view/[matchId]` | `src/app/live-view/[matchId]/page.tsx` | **Same-Browser Prototype Only** | Auth check (`lines 29-38`) only runs `setTimeout(300)` and verifies `token.trim().length > 0` when `access === "approved"` (any string passes). Syncs strictly via `BroadcastChannel` (`lines 55-82`) and local `recoverActiveMatch(matchId)` (`line 53`). Fails across devices. |
| `/live-score/[matchId]` | `src/app/live-score/[matchId]/page.tsx` | **Broken Mockup** | Token check (`lines 23-28`) uses `setTimeout(800)` and `if (!token || token.length > 0)` — **always evaluates `true`**! Mounts `<ScoringInterface role="CO_SCORER" />` (`line 73`) **without setting `matchId` in `useMatchStore` or calling `recoverActiveMatch(matchId)`**. Because `useMatchStore.matchId` starts `null`, `ScoringInterface.tsx:953` (`if (!matchId) return;`) exits immediately—so it doesn't even subscribe to `BroadcastChannel`! |
| `/claim-match` | `src/app/claim-match/page.tsx` | **Pure Mockup + 404 Redirect** | Accepts any 6-char code after `setTimeout(1500)` (`lines 26-35`), performs no DB/API claim, and calls `router.push("/dashboard")` (`line 34`)—a route that **does not exist**. |
| `/dashboard/match/[matchId]` | `src/app/dashboard/match/[matchId]/page.tsx` | **Pure Hardcoded Mock** | Ignores `matchId` and renders hardcoded `"Roger"` vs `"Rafa"`, score `1-0, 4-3, 45-30` (`playerPoints * 15` = `45` at `line 82`!), `activeObservers: 2`, and `"Win Probability: 62%"` after `setTimeout(1200)` (`lines 18-26`). |
| `/api/share/teaser` | `src/app/api/share/teaser/route.ts` | **Volatile Prototype + PII Leak** | Uses module-level in-memory `Set<string>()` (`mockEmailLogDb`, `line 6`), which resets on cold start and isn't shared across instances. Minimal `!email.includes("@")` validation (`line 13`), no rate limiting/auth, no real email transport, and logs raw PII (`normalizedEmail`, `matchSummary`) via `console.log` (`lines 47-49`). |
| `/data` | `src/app/data/page.tsx` | **Placeholder** | 10-line static stub (`"coming in Phase 2"`). |
| `/learn` | `src/app/learn/page.tsx` | **Placeholder** | 10-line static stub (`"coming in Phase 3"`). |

### Missing PRD Surfaces & Orphaned Code
- **Unused / Orphaned Modules (0 imports anywhere in `src/`):**
  - `src/hooks/useLiveMatch.ts` (intended Firebase/Supabase listener hook; currently a `setTimeout` mock).
  - `src/components/gametime/ConflictResolutionUI.tsx` (PRD Section 14 multi-contributor UI—never mounted).
  - `src/components/share/MatchShareQR.tsx` (superseded by `MatchShareModal.tsx`).
- **Non-Functional Global UI:** `src/components/AIAssistantButton.tsx` (mounted in `src/app/layout.tsx:26`) has no click handler, modal, or API.
- **PRD MVP / Phase 1–4 Capabilities Completely Absent:**
  - **Auth & Cross-Device Continuity (PRD 7, 67):** No user accounts, sessions, login/signup, or cloud sync.
  - **Forgiving Point Entry (PRD 4.1):** `ScoringInterface.tsx:281-286` exposes only 4 classifications (`ACE`, `WINNER`, `FORCED_ERROR`, `UNFORCED_ERROR`). `PointClassification.DOUBLE_FAULT`, `OPPONENT_WINNER`, `OPPONENT_FORCED_ERROR` (`src/models/types.ts:124-126`) aren't exposed as buttons, and there is no `"Unknown / Skip"` option (PRD 4.1 explicitly requires *"Missing information must be stored as unknown/not recorded"*).
  - **Post-Match Wrapped Recap & Reflections (PRD 20, 21):** `ScoringInterface.tsx:1083` has `// Future: navigate to /recap/:matchId`; no `/recap/[matchId]` route or `PlayerReflection` capture exists.
  - **Post-Match Point Editing & Audit Log (PRD 17):** No edit-after-point or edit-after-match flow exists beyond in-memory LIFO undo (`undoLastPoint`).
  - **Analytics ("My Tennis"), Head-to-Head & UTR Integration (PRD 10, 23, 24):** Not built.
  - **Learn, Coach Dashboard & Admin Dashboard (PRD 29–47, 51):** Not built. Also `src/app/PHASE_1B_SPEC.md` is 0 bytes.

---

## 2. Persistence & Sync Architecture Audit

### 2.1 The Cross-Device `BroadcastChannel` Illusion (Critical Gap)
- **What UI promises:**
  - `ScoringInterface.tsx:1178-1185, 1232-1236` opens `MatchShareModal` (`src/components/share/MatchShareModal.tsx`), which renders two QR codes and copyable URLs:
    - Spectator: `${baseUrl}/live-view/${matchId}?token=${token}_spectator&access=${accessMode.toLowerCase()}` (`line 28`)
    - Co-Scorer: `${baseUrl}/live-score/${matchId}?token=${token}_coscorer` (`line 29`)
  - Note: `ScoringInterface.tsx:1232-1236` does not pass `token`, so `MatchShareModal.tsx:19` uses the hardcoded literal `"live_token"`.
  - Similarly, `GuestMatchTransferUI.tsx:26-39` fakes a 6-character `claimCode` via `Math.random().toString(36)` (`line 32`) with no server persistence, and `syncPendingMatches()` (`matchStore.ts:1235-1255`) fakes cloud sync via `setTimeout(..., 200)` (`line 1244`) before marking `synced: 1` (`line 1245`).
- **What actually runs:**
  - `ScoringInterface.tsx:954`, `matchStore.ts:521, 1043`, and `src/app/live-view/[matchId]/page.tsx:55` communicate exclusively via `new BroadcastChannel('courtedge-live-score-${matchId}')`.
  - `src/hooks/useLiveMatch.ts` (which outlines Firestore `onSnapshot` / Supabase realtime listeners) is dead code.
- **Why this fails:**
  1. `BroadcastChannel` is strictly confined to **same origin + same browser + same device**. Scanning a QR code from a parent's or coach's phone creates zero network traffic; their browser has an empty local `CourtEdgeDB` and sees `"Player vs Opponent"` `0-0`.
  2. Even on the *same browser*, `PRIMARY` (`ScoringInterface.tsx:1004-1023`) **never listens for `REQUEST_STATE`**, even though `live-view/[matchId]/page.tsx:56` and non-primary `ScoringInterface.tsx:1030` emit `REQUEST_STATE` on mount—so late-joining tabs stay blank until the next point is scored.
  3. `/live-score/[matchId]` (`page.tsx:73`) never initializes `matchId` in `useMatchStore`, preventing `ScoringInterface.tsx:953` from even opening the `BroadcastChannel`.

### 2.2 Dexie Schema (`src/lib/db.ts`) vs. `types.ts` & Phase 2–4 Requirements
- **Schema Version Drift:** `db.ts:15` comments `// Tournament-grade scoring settings (v3)`, yet `CourtEdgeDB` (`lines 73-91`) only declares `version(1)` and `version(2)`.
- **Current Dexie Indexes (`db.ts:84-90`):**
  - `matches`: `'id, status, synced, date'`
  - `sets`: `'id, matchId, setNumber'`
  - `games`: `'id, setId, matchId, gameNumber'`
  - `points`: `'id, gameId, matchId, pointNumber, isCritical'`
  - `notes`: `'id, matchId, scope, scopeRefId'`
- **Missing Indexes Needed for Phase 2 Multi-Match Analytics (PRD 23–24):**
  - `matches`: missing `playerId`, `opponentId`, `opponentName` (Head-to-Head), `surface`, `indoor`, `format`, `source`, `updatedAt`, and compound indexes `[playerId+date]`, `[opponentName+date]`, `[surface+date]`, `[synced+updatedAt]`. (Currently `matchStore.ts:1268, 1284` executes full-table `db.matches.toArray()` scans twice + N+1 `points.count()` queries on startup.)
  - `games`: missing `[setId+gameNumber]` (causes cross-set ordering confusion when `gameNumber` resets per set).
  - `points`: missing `classification`, `shotType`, `winner`, `server`, `isUncertain`, `pressureContext`, plus compound `[matchId+classification]`, `[matchId+winner]`, `[gameId+pointNumber]`.
  - `notes`: missing `[matchId+scope]`, `createdAt`.
- **`DBMatch` (`db.ts:5-19`) vs. `Match` (`types.ts:73-85`) & PRD Section 12/20/23 Missing Fields:**
  - `Match` (`types.ts`) defines `playerId`, `opponentId`, `location`, `indoor`, and `'SCHEDULED'`.
  - `DBMatch` (`db.ts`) omits: `playerId` (relies only on unvalidated `playerName` string), `opponentId`, `opponentUTR`, `tournament`, `location`, `venue`, `indoor`, `weather`, `startedAt`, `endedAt`, `durationSeconds` (required by PRD 20), `startingCourtSide` (PRD 12), `finishReason`, `winner`, `source` (`'GAMETIME' | 'UTR_IMPORT'` required by PRD 10), `updatedAt`, `remoteId` / `syncVersion`.
- **Missing Domain Entities in `db.ts` (PRD 4.1, 14, 17, 21, 58):**
  - **Unknown/Skipped Points (PRD 4.1):** `DBPoint.classification` (`db.ts:48`) is required `string`; `PointClassification` lacks an `UNKNOWN` / `NOT_RECORDED` state.
  - **Multi-Contributor Observations (PRD 14):** `types.ts:137-152` models `Observation[]` and `CriticalPointFlag[]` per point, and `ConflictResolutionUI.tsx` expects multi-observer `ConflictingObservation` rows, yet `db.ts` has **no `observations` table** and `DBPoint` stores only one scalar `classification`/`shotType`/`winner`.
  - **Player Reflections (PRD 21) & Edit Audit Log (PRD 17):** Absent from both `types.ts` and `db.ts`.

### 2.3 Split-Brain Storage: `profileStore.ts` (`localStorage`) vs. Dexie (`IndexedDB`)
- `useProfileStore` (`src/stores/profileStore.ts:62-63`) persists `{ profile, hasCompletedOnboarding }` to `localStorage` (`courtedge-profile`).
- `CourtEdgeDB` (`src/lib/db.ts`) persists matches to `IndexedDB` keyed by `playerName: string` (`db.ts:7`) with no `playerId` FK; `MatchSetupForm.tsx:14` initializes `playerName: ""` without even reading `useProfileStore`.
- **Consequences:**
  1. **Referential Orphan & Split-Brain Risk:** Editing name or invoking `resetProfile()` (`profile/page.tsx:445`) alters/clears `localStorage` independently of IndexedDB; past matches remain unlinked or misattributed across name typos (`"Alex"` vs `"Alex R."`).
  2. **Zero Multi-User / Profile Switching:** `OnboardingWizard.tsx:242` hardcodes `userId: 'local-user'`. A parent scoring two junior siblings on one device, a coach switching players, or a guest scorer using the same browser cannot isolate data.
  3. **Synchronous + Worker-Inaccessible:** `localStorage` is synchronous, ~5MB limited, causes SSR hydration checks (`mounted` + ESLint `set-state-in-effect` errors in `profile/page.tsx:96` and `parent-approval/page.tsx:22`), and **cannot be read inside Service Workers** during background sync.

---

## 3. Code Modularity, Maintainability & Scalability Hotspots

### 3.1 `src/stores/matchStore.ts` (1,528 lines, 49.8 KB)
- **God-Store Coupling:** Mixes (1) pure tennis rules (`lines 11-355, 585-910`), (2) imperative Dexie persistence (`confirmSetup`, `confirmPoint`, `undoLastPoint`, `recoverActiveMatch`), (3) sync/BC messaging (`lines 521-533, 1043-1049, 1235-1255`), and (4) transient UI flags (`pendingPointNote`, `pressurePromptDismissed`, `showChangeEnds`, approval modal state). Zero unit tests can exercise scoring rules without mocking IndexedDB/DOM.
- **Verified Persistence & Undo Correctness Bugs:**
  1. **Mid-Set Refresh Data Loss (`lines 681-781` vs `1381-1382`):** When a game is won but `!setWon`, `confirmPoint` increments `newScore.playerGames` / `opponentGames` in memory and creates the next `DBGame` (`lines 742-752`), **but never updates `db.sets` (`playerGames`, `opponentGames`)**. `db.sets` is only updated when `setWon === true` (`line 792`). Yet `recoverActiveMatch` reads `activeSet.playerGames` and `activeSet.opponentGames` (`lines 1381-1382`)—so refreshing mid-set resets the displayed set game score to `0-0`.
  2. **Non-Transactional Writes:** `confirmSetup` (`lines 462-464`), `confirmPoint` (`lines 582, 681, 752, 792, 870, 881, 809`), and `undoLastPoint` (`lines 1057-1077`) execute sequential `await db.*` mutations without `db.transaction('rw', ...)`. A crash mid-transition corrupts relational state.
  3. **In-Memory Undo Footprint & Gaps:** `UndoSnapshot` (`lines 66-91`) clones `setsPlayed: [...state.setsPlayed]` (`line 556`) on every point into an unbounded `undoStack` (`lines 658, 721, 757, 811, 836, 887`), yet is wiped on reload (`line 1500`). Moreover, `resolveSetTiebreakDecision` (`line 914`) and `resolveMatchTiebreakDecision` (`line 951`) neither push undo snapshots nor persist `tiebreakTargetPoints` to Dexie (`recoverActiveMatch` hardcodes `10`/`7` at `line 1460`), and `switchServer`/`manualChangeEnds` (`lines 1021-1035`) only mutate Zustand without updating `db.games`.
  4. **Recovery O(N) Table Scans:** `recoverActiveMatch` (`lines 1268-1298`) runs `db.matches.toArray()` twice and executes N+1 `points.count()` queries, plus loads all points for the match (`line 1371`) instead of querying `activeGame.id`.
  5. **BroadcastChannel Serialization Overhead:** `ScoringInterface.tsx:957-983` posts the full `serializableState` (including `setsPlayed[]`) on every point/score mutation rather than lightweight incremental events.
- **Recommended Refactoring:**
  1. Extract pure functional `src/lib/scoring/tennisEngine.ts` (zero side-effects, deterministic state reducer + event log replay, protected by Vitest).
  2. Extract `src/lib/repositories/matchRepository.ts` using atomic `db.transaction('rw', ...)` and soft-delete/event-sourced undo (`revertedAt` or command log) so undo survives reloads cleanly with O(1) snapshot delta.
  3. Split `useMatchStore` into `useActiveMatchStore` (scoring + UI), `useMatchSyncStore` (outbox/network), and `useCollabStore` (co-scorer role + approvals).

### 3.2 `src/components/gametime/ScoringInterface.tsx` (1,512 lines, 64.9 KB) + `PlayByPlayTimeline.tsx`
- **Monolith & Bundle Coupling:** Bundles 11 components/modals (`PointNoteInput`, `ScoreDisplay`, `ChangeEndsBanner`, `ManualSwitchButton`, `CourtSideIndicator`, `TiebreakBadge`, `DecisionModal`, `NoAdIndicator`, `MatchCompletionModal`, `ScoringInterface`) plus WakeLock, `BroadcastChannel`, and Co-Scorer guardrail workflows. Because `src/app/live-view/[matchId]/page.tsx:6` imports `ScoreDisplay, TiebreakBadge, CourtSideIndicator` from `ScoringInterface.tsx`, the read-only spectator bundle pulls in scorer-only modules (`MatchShareModal`, `react-qr-code`, `GuestMatchTransferUI`, `FinishMatchModal`, `NotesPanel`).
- **Duplicated Speech-to-Text Logic:** `PointNoteInput` (`ScoringInterface.tsx:33-187`) duplicates `TENNIS_VOCAB`, `processTennisVocab`, and raw `SpeechRecognition` lifecycle code that already lives in `src/hooks/useSpeechToText.ts` (`lines 45-188`, used by `NotesPanel.tsx:5, 33`).
- **Render & Query Churn:** `ScoringInterface` subscribes to root `score` (`line 779`), re-rendering all children on every score change; `PlayByPlayTimeline.tsx:180` re-queries 3 Dexie tables on every `score` change.
- **Timeline Ordering & Flag Styling Bugs (`PlayByPlayTimeline.tsx`):** `timeline.sort((a, b) => b.pointNumber - a.pointNumber)` (`line 171`) interleaves points across games because `pointNumber` resets to `1` each game (`matchStore.ts:572`). Also badge styling checks `"WORTH REVIEWING"` and `"SYSTEM DETECTED"` with spaces (`lines 265-266`) instead of `WORTH_REVIEWING` / `SYSTEM_DETECTED` (`types.ts:129`).
- **Recommended Refactoring:** Split into `ScoreboardCard.tsx` (lightweight shared display), `PointWizard.tsx`, `PointNoteInput.tsx` (using `useSpeechToText`), `TiebreakDecisionModal.tsx`, `MatchCompletionModal.tsx`, `CoScorerGuardrailModals.tsx`, and a dedicated `useLiveMatchSync` hook.

---

## 4. Offline PWA, AI & Backend Infrastructure Readiness

### 4.1 True Offline PWA Readiness (Not Cold-Boot Ready)
- **Verified Current State:**
  - `public/` contains only template SVGs (`file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`).
  - No `src/app/manifest.ts` or `manifest.json`; no Service Worker (`sw.js`, Serwist, or Workbox); `next.config.ts` has zero PWA/header config.
  - Connectivity relies exclusively on `navigator.onLine` (`Navigation.tsx:16, 140`; `matchStore.ts:412`), which Next.js 16's own docs (`node_modules/next/dist/docs/01-app/02-guides/offline-support.md:145`) note gives false positives on WiFi without upstream internet ("lie-fi").
- **Impact at the Court:** If a user opens `/gametime` (or refreshes the tab or launches a bookmark) at a court with zero cell bars, **the app fails to load** because the browser cannot fetch the Next.js HTML document or `/_next/static/*` JS/CSS bundles.
- **Recommended PWA Architecture (Aligned with Next.js 16.3.6 Docs & ADR-004):**
  1. Add `src/app/manifest.ts` (`MetadataRoute.Manifest`, `display: 'standalone'`, `start_url: '/gametime'`, PNG icons `192x192` & `512x512`) and `/sw.js` security headers in `next.config.ts` (per `node_modules/next/dist/docs/01-app/02-guides/progressive-web-apps.md`).
  2. Configure **Serwist** (`@serwist/next` webpack build mode, matching ADR-004 `npx next build --webpack`) to precache app shell routes (`/`, `/gametime`, `/data`, `/learn`, `/profile`) + static bundles + fonts, with Network-First + App Shell fallback for navigations.
  3. Build an **IndexedDB Sync Outbox** (with idempotency keys and exponential backoff triggered on app foreground, online event, and periodic probe—not Background Sync API alone due to iOS Safari limitations).
  4. Remove the hard network dependency in `GlobalCitySearch.tsx:43` (`nominatim.openstreetmap.org`) by allowing manual/cached offline entry.

### 4.2 AI Architecture Readiness (PRD Section 59)
- **Current State:** Zero AI backend, prompt pipeline, or analytics layer exists (`AIAssistantButton.tsx` is an inert button).
- **Recommended Architecture (Structured Retrieval + Tool-Calling, Cost-Controlled):**
  1. **Source-of-Truth Analytics Layer First (PRD 59):** Never pass raw point arrays to an LLM or let an LLM perform arithmetic. Compute deterministic TypeScript/SQL statistics (`match_summaries`, `player_metric_trends`, pressure conversions, error/winner splits, sample sizes `n`, confidence thresholds per PRD 4.2/25/61) first.
  2. **Scoped Tool-Calling API (`/api/ai/assistant`):** Server route classifies intent and invokes typed, permission-checked DAL tools (`getMatchSummary`, `getTrendsByWindow`, `getHeadToHead`, `searchObservationsAndReflections`), enforcing junior privacy & scorer scoping (PRD 13, 60) server-side.
  3. **Targeted Hybrid Retrieval:** Only use semantic vector search (`pgvector`) over unstructured `notes`, `playerReflections`, and `Learn` lessons when query intent requires text retrieval.
  4. **Caching & Tiered Models (PRD 37, 57, 65):**
     - Generate post-match `ai_insights` **once** per `(matchId, contentHash)` and cache in DB.
     - Pre-generate Learn lessons once via Admin approval workflow (PRD 37)—never per view.
     - Use low-cost fast models for routing/summarization and frontier reasoning only for deep multi-match diagnostics, gated by per-user quota tracking.

### 4.3 Backend, Database & Realtime Stack Recommendation

| Stack Option | Fit for CourtEdge PRD & Constraints | Verdict |
| --- | --- | --- |
| **Supabase (Postgres + Auth + Realtime + RLS + `pgvector`) + Next.js App Router DAL** | Relational SQL handles Phase 2 multi-match aggregations (`last N`, surface, H2H, pressure splits) natively without N+1 duplication. **Supabase Realtime** (`Broadcast` for live score ticks + Postgres persistence) fixes `/live-view` & `/live-score` cross-device immediately. **Postgres RLS** enforces junior consent, coach read-only links, and temporary match-only scorer tokens at the DB layer. `pgvector` supports PRD 59 retrieval in the same DB. Predictable free/low-cost tier ($0–$25/mo) with zero vendor lock-in. | **RECOMMENDED** |
| **Firebase (Firestore + Auth)** | Good offline sync listeners, **but** poor fit for Phase 2 relational/windowed multi-match SQL aggregations without heavy denormalization or BigQuery export; brittle security rules for multi-role minor/coach/temp-scorer permissions. | Not Recommended |
| **Convex** | Great reactive TypeScript DX, **but** proprietary DB/runtime lock-in and weaker ad-hoc SQL analytics / `pgvector` maturity compared to Postgres. | Secondary Alternative |
| **Custom Next.js APIs + Self-Hosted Postgres + Custom WS Server** | Serverless Next.js hosts cannot natively maintain stateful WebSocket rooms without external pub/sub; excessive operational overhead for lean stage. | Over-Engineered |

---

## 5. Prioritized Architecture Remediation Roadmap

1. **P0 — Fix Persistence Integrity & Remove False-Security/Sync Illusions:**
   - Fix `confirmPoint` (`matchStore.ts`) to persist `db.sets` game counts on every game win and wrap Dexie writes in `db.transaction('rw', ...)`; persist `server` changes and `tiebreakTargetPoints`.
   - Remove/disable fake `"All matches synced!"` (`syncPendingMatches`), fake `/claim-match`, hardcoded `/dashboard/match/[matchId]`, and `/api/share/teaser` console PII logging; lock `/parent-approval` defaults to `false` (private-by-default) and remove open-pass auth in `/live-score` and `/live-view`.
2. **P1 — True Offline PWA Cold-Boot + Engine Refactor + Test Safety Net:**
   - Extract pure `tennisEngine.ts` + `matchRepository.ts` from `matchStore.ts`, add Vitest suite covering tennis rules/tiebreaks/undo/recovery, decompose `ScoringInterface.tsx` (eliminating duplicate `SpeechRecognition` and unbundling `ScoreDisplay`), and fix `PlayByPlayTimeline.tsx` cross-game sorting.
   - Add `src/app/manifest.ts`, Serwist webpack SW caching (`next build --webpack`), and IndexedDB schema `v3` (adding `playerId`, `opponentId`, `indoor`, `weather`, `venue`, `tournament`, `opponentUTR`, `durationSeconds`, `observations`, `playerReflections`, `UNKNOWN` point state, and query indexes).
3. **P2 — Supabase Cloud Foundation, Auth/Consent & Real Cross-Device Live Sync:**
   - Introduce Supabase Auth + Postgres schema + RLS (scoped minor consent via signed email verification tokens, coach read-only connections, match-scoped temporary scorer tokens).
   - Migrate `profileStore` from `localStorage` into Dexie/Supabase-backed player profiles (`userId`-scoped) to eliminate split-brain storage.
   - Replace `BroadcastChannel` + dead `useLiveMatch.ts` with a dual adapter (`Supabase Realtime` online + `IndexedDB Outbox` offline).
4. **P3 — Phase 2 Analytics & Phase 3 AI Coach:**
   - Build deterministic `My Tennis` analytics & Wrapped `/recap/[matchId]` over indexed Dexie/Postgres queries, then layer `/api/ai/assistant` tool-calling + cached `ai_insights` per PRD Section 59.
