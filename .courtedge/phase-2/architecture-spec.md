# CourtEdge Phase 2 ("My Tennis") — Technical Architecture, Module Boundaries & Data Contracts

**Author:** `courtedge-tech-lead`
**Status:** `APPROVED_ARCHITECTURE_SPEC` (Read-only review complete; no `src/` files modified)
**Target Scope:** `/data`, `/data/[matchId]`, `src/lib/analytics/*`, and bounded integration into `ScoringInterface.tsx` / `Navigation.tsx` (under CTO sequencing).
**ADR Compliance:** ADR-001 (No CV), ADR-003 (100% local-first IndexedDB), ADR-004 (`tsc` + `lint` + `next build --webpack`), ADR-010 (security containment of disabled routes).

---

## 1. Module Architecture & Persistence Boundary (`src/lib/analytics/`)

### 1.1 Schema & Store Non-Modification Guarantee
- **`src/lib/db.ts` (v2):** **Zero schema changes required.** All 5 tables (`matches`, `sets`, `games`, `points`, `notes`) and all needed indexes (`matches.date`, `matches.status`, `sets.matchId`, `games.matchId`, `points.matchId`, `notes.matchId`) already exist (`src/lib/db.ts:80-99`).
- **`src/stores/matchStore.ts`:** **Zero edits to scoring rules or persistence logic.** Pure analytics helpers mirror `getSetsToWin` (`matchStore.ts:201-214`), `parseTargetGames` (`matchStore.ts:223-261`), and `tiebreakServerForPoint` (`matchStore.ts:284-292`) without importing `@/stores/matchStore` (which transitively imports `zustand` and `db`).

### 1.2 Exact File Split (`src/lib/analytics/`)

All calculation modules are **100% pure TypeScript** (zero `dexie`, zero `zustand`, zero `window`/`document`, zero TypeScript `enum` declarations, using `import type` only) so Node 24/26 native `--test` runs with **zero IndexedDB mocks**.

| File | Responsibility | Allowed Imports |
| --- | --- | --- |
| `src/lib/analytics/types.ts` | Pure input/output interfaces, canonical union types, view-model DTOs (`AnalyticsPointRecord` explicitly omits `undo`). | None (`export type`/`interface` only) |
| `src/lib/analytics/rules.ts` | `getSetsToWin`, `parseTargetGames`, `tiebreakServerForPoint`, status/surface/format/player-key normalization, `normalizeClassification`, `normalizeShotType`, `parsePointFlags`, `parseTimestampMs`, `formatPointLabel`. | `./types` |
| `src/lib/analytics/stats.ts` | `safeDiv`, `pct`, `wilsonInterval95`, `twoProportionZTest`, sample-size gate constants (`n_min`, coverage thresholds). | `./types` |
| `src/lib/analytics/outcome.ts` | `resolveMatchOutcome`, `buildSetScoreLine` (handles natural completion without `DBMatch.winner`, forfeits, cancellations, legacy sets). | `./types`, `./rules` |
| `src/lib/analytics/replay.ts` | `replayMatchTimeline` (orphan filtering, deterministic sorting, pre-point score/server/tiebreak/pressure-flag reconstruction, leverage $H/L$ classification). | `./types`, `./rules` |
| `src/lib/analytics/notes.ts` | `aggregateMatchFlagsAndNotes` (independent flag buckets, flagged point outcomes, chronological point/game/match notes, `QUICK_TAGS` frequency counts). | `./types`, `./rules` |
| `src/lib/analytics/matchMetrics.ts` | `computeSingleMatchAnalytics` (combines `outcome`, `replay`, `notes`, `stats` into single-match view model + serve/return, classifications, winner shot breakdown, momentum/streaks, set splits, integrity report). | `./types`, `./rules`, `./stats`, `./outcome`, `./replay`, `./notes` |
| `src/lib/analytics/careerMetrics.ts` | `extractPlayerCohorts`, `filterMatchBundles`, `computeCareerAnalytics` (cohort separation, status/surface/format/date filters, multi-match splits, opponent H2H, rolling Recent-$N$ vs Prior-$N$ trends). | `./types`, `./rules`, `./stats`, `./outcome`, `./matchMetrics` |
| `src/lib/analytics/index.ts` | Public barrel re-exporting pure types & calculators **only** (MUST NOT re-export `loader.ts`). | Pure modules above |
| `src/lib/analytics/loader.ts` | **Sole Dexie boundary.** Batch-loads IndexedDB, strips `DBPoint.undo`, validates `[matchId]` route param, sanitizes control characters. | `@/lib/db`, `./types` |

> **Node Test Compatibility Note:** Keep internal imports inside `src/lib/analytics/` extensionless (`./types`, `./rules`) to satisfy `tsconfig.json` (`moduleResolution: "bundler"` without `allowImportingTsExtensions`). `tests/analytics.test.mjs` should use a minimal `node:module` `registerHooks` resolver for `./` → `.ts` and `@/lib/analytics` → `src/lib/analytics/` (same proven pattern as `tests/scoring.test.mjs`, but **without** any Dexie mock needed for pure modules). Avoid TS `enum`s so Node 24+ type-stripping handles all pure modules natively.

### 1.3 Dexie Batch-Loading & `UndoSnapshot` Stripping (`loader.ts`)

```ts
// Core loader contracts in src/lib/analytics/loader.ts
export function validateMatchIdParam(raw: unknown): string | null;
export function stripPointUndo(point: DBPoint): AnalyticsPointRecord;
export async function loadAllAnalyticsBundles(): Promise<AnalyticsMatchBundle[]>;
export async function loadSingleMatchBundle(matchId: string): Promise<AnalyticsMatchBundle | null>;
```

- **`loadAllAnalyticsBundles()` query strategy:**
  1. `const matches = await db.matches.orderBy('date').reverse().toArray();`
  2. If `matches.length === 0`, return `[]`.
  3. Extract `matchIds = matches.map((m) => m.id)` and execute **one parallel `Promise.all`**:
     - `db.sets.where('matchId').anyOf(matchIds).toArray()`
     - `db.games.where('matchId').anyOf(matchIds).toArray()`
     - `db.points.where('matchId').anyOf(matchIds).toArray()`
     - `db.notes.where('matchId').anyOf(matchIds).toArray()`
  4. Immediately strip `DBPoint.undo` (`const { undo: _u, ...cleanPoint } = p`) while partitioning rows into `Map<string, ...>` keyed by `matchId` ($O(N)$, 5 IndexedDB queries total, zero $N+1$ reads, zero `UndoSnapshot` graphs retained in memory).
- **`loadSingleMatchBundle(matchId)`:**
  1. Call `validateMatchIdParam(matchId)`; return `null` if invalid.
  2. `const match = await db.matches.get(validatedId);` if `!match`, return `null`.
  3. Batch-load child tables in parallel via `.where('matchId').equals(validatedId).toArray()`, stripping `undo`.

---

## 2. Scoring Engine Contract Verification (`matchStore.ts` Reconciliation)

### 2.1 Natural `COMPLETED` Without `DBMatch.winner` / `completionReason`
- **Verified in `matchStore.ts:816`:** Natural match-point completion executes `db.matches.update(matchId!, { status: 'COMPLETED' })` without setting `winner` or `completionReason`. Meanwhile `finishMatch()` (`matchStore.ts:1162-1207`) writes `completionReason` (`'COMPLETED' | 'PLAYER_FORFEIT' | 'OPPONENT_FORFEIT' | 'CANCEL'`) and `winner` (which is `undefined` if manually completed while sets are tied, e.g. `1-1` via Co-Scorer approval at `L934`).
- **`resolveMatchOutcome` priority order:**
  1. Normalize `status`: trim + uppercase; map `'IN-PROGRESS'` → `'IN_PROGRESS'`.
  2. If `completionReason === 'CANCEL'` or `status === 'ABANDONED'` → `isDecided = false`, `outcome = null`, `bucket = 'ABANDONED'`.
  3. If `status !== 'COMPLETED'` (`'IN_PROGRESS'` / `'SUSPENDED'`) → `isDecided = false`, `outcome = null`.
  4. For `status === 'COMPLETED'`:
     - `PLAYER_FORFEIT` → `isDecided = true`, `outcome = 'LOSS'`, `isForfeit = true`, `outcomeSource = 'FORFEIT'`.
     - `OPPONENT_FORFEIT` → `isDecided = true`, `outcome = 'WIN'`, `isForfeit = true`, `outcomeSource = 'FORFEIT'`.
     - `match.winner === 'PLAYER'` / `'OPPONENT'` → `isDecided = true`, `outcome = 'WIN' | 'LOSS'`, `outcomeSource = 'EXPLICIT_WINNER'`.
     - Otherwise derive set wins from `DBSet.winner` (or for legacy sets missing `DBSet.winner`, infer set winner from `DBGame` rows only when the set reached a valid set-win condition: a completed tiebreak game OR `max(pg, og) >= targetGames && abs(pg - og) >= 2`):
       - Let `setsToWin = getSetsToWin(match.format)`.
       - If `playerSets >= setsToWin && playerSets > opponentSets` → `'WIN'` (`outcomeSource = 'INFERRED_SETS'`).
       - Else if `opponentSets >= setsToWin && opponentSets > playerSets` → `'LOSS'` (`outcomeSource = 'INFERRED_SETS'`).
       - Else if `playerSets !== opponentSets && (playerSets > 0 || opponentSets > 0)` → leader wins (`'INFERRED_SETS'`).
       - Else (e.g., `0-0` or tied `1-1` manual completion) → `isDecided = false`, `outcome = null`, `bucket = 'UNDECIDED_COMPLETED'`.
- **Forfeit Set/Game honesty:** Incomplete sets/games at forfeit are **never** fabricated into `Sets W-L` or `Games W-L`. Only sets/games with an on-court `winner` count toward `Sets W-L` / `Games W-L`, while the match outcome still counts in Match W-L tagged `"Forfeit"`.

### 2.2 `DBSet.tiebreak` Undo Bug & Match-Tiebreak Detection
- **Verified in `matchStore.ts:729`:** `undoSnapshot.previousSetData.tiebreak` uses `Boolean(score.isMatchTiebreak)`, which evaluates to `false` during a standard set tiebreak — so undoing match point of a set tiebreak resets `DBSet.tiebreak = false` while the active `DBGame` remains `isTiebreak: true`.
- **Canonical rule:**
  - Never rely on `DBSet.tiebreak` alone to identify a tiebreak!
  - On every `DBGame`, compute:
    ```ts
    const isMatchTiebreak = Boolean(
      game.isMatchTiebreak ?? (game.isTiebreak && set.tiebreak && game.gameNumber === 1)
    );
    const isTiebreak = Boolean(game.isTiebreak || isMatchTiebreak);
    const tbTarget = (typeof game.tiebreakTargetPoints === 'number' && Number.isFinite(game.tiebreakTargetPoints) && game.tiebreakTargetPoints >= 1)
      ? game.tiebreakTargetPoints
      : (isMatchTiebreak ? 10 : 7);
    ```
    *(Matches `recoverActiveMatch` at `matchStore.ts:1445-1446`.)*
  - Derive per-set `playerGames` / `opponentGames` from completed non-match-tiebreak `DBGame`s (`!isMatchTiebreak && g.winner != null`) whenever `gamesInSet.length > 0`, falling back to `DBSet.playerGames`/`opponentGames` only when `gamesInSet.length === 0`.
  - A set tiebreak (`isTiebreak && !isMatchTiebreak`) counts as `1` game in `Games W-L` (`7-6`); a 10-point match tiebreak (`isMatchTiebreak`) counts as `1` set in `Sets W-L` and `Tiebreaks W-L` and is **excluded** from `Games W-L` (and displayed in scorelines via `matchTiebreakScore: { playerPoints, opponentPoints }`, e.g., `[10-6]`, rather than `1-0`).

### 2.3 `DBPoint.server` vs `DBGame.server` (Tiebreak `switchServer` Drift)
- **Verified in `matchStore.ts:584, 616-618, 1067-1084`:** `switchServer()` updates `DBGame.server` in standard games, but in tiebreaks `switchServer()` uses `score.tiebreakFirstServer ?? currentServer` without toggling `tiebreakFirstServer`, while `confirmPoint` still writes `DBPoint.server = score.currentServer`.
- **Canonical server attribution:**
  - **Point-level metrics (`Service Points Won %`, `Return Points Won %`, `Ace Rate`, pre-point BP detection):** Always authoritative on `DBPoint.server` (when `'PLAYER' | 'OPPONENT'`), falling back only if missing/corrupted to `tiebreakServerForPoint(pointIndexInGame, validGameServer)` (tiebreaks) or `validGameServer` (standard games).
  - **Game-level metrics (`Service Games Held %`, `Return Games Broken %`):** Computed strictly on completed non-tiebreak games (`!isTiebreak && !isMatchTiebreak && game.winner != null`). Exclude **all** tiebreaks. Use `DBGame.server` when valid (since `switchServer` updates `DBGame.server` on standard games), falling back to the first valid `DBPoint.server` in that game. If a standard game contains mixed `DBPoint.server` values, record a non-fatal warning in `integrity.anomalies`.

### 2.4 Non-Mutually-Exclusive Pressure Flags vs `detectPressureContext`
- **Verified in `matchStore.ts:306-356`:** `detectPressureContext` is transient UI state (not persisted per point except optional `'SYSTEM_DETECTED'` flag) and collapses overlapping states into a single priority value (`MATCH_POINT > SET_POINT > BREAK_POINT > BREAK_POINT_AGAINST`).
- **Canonical replay (`replayMatchTimeline`) pre-point boolean flags:**
  - In standard games (`!isTiebreak && !isMatchTiebreak`) at pre-point `(pp, op)`:
    - `isNoAdDecidingPoint = scoringFormat === 'no-ad' && pp === 3 && op === 3`
    - `playerCanWinGame = isNoAdDecidingPoint || (pp >= 3 && pp > op)`
    - `opponentCanWinGame = isNoAdDecidingPoint || (op >= 3 && op > pp)`
    - `isBreakPointForPlayer = server === 'OPPONENT' && playerCanWinGame`
    - `isBreakPointAgainstPlayer = server === 'PLAYER' && opponentCanWinGame`
    - `playerCanWinSet = playerCanWinGame && (playerGames + 1 >= targetGames) && (playerGames + 1 - opponentGames >= 2)`
    - `opponentCanWinSet = opponentCanWinGame && (opponentGames + 1 >= targetGames) && (opponentGames + 1 - playerGames >= 2)`
    - `matchNotYetDecided = playerSets < setsToWin && opponentSets < setsToWin`
    - `playerCanWinMatch = matchNotYetDecided && playerCanWinSet && (playerSets + 1 >= setsToWin)`
    - `opponentCanWinMatch = matchNotYetDecided && opponentCanWinSet && (opponentSets + 1 >= setsToWin)`
  - In tiebreaks (`isTiebreak || isMatchTiebreak`) with `tbTarget`:
    - `playerCanWinTB = (pp + 1 >= tbTarget) && ((pp + 1) - op >= 2)` *(handles custom `tbTarget = 1` margin-of-2 rule in `matchStore.ts:610`)*
    - `opponentCanWinTB = (op + 1 >= tbTarget) && ((op + 1) - pp >= 2)`
    - `isBreakPointForPlayer = false`, `isBreakPointAgainstPlayer = false`
    - `playerCanWinSet = !isMatchTiebreak && playerCanWinTB`
    - `opponentCanWinSet = !isMatchTiebreak && opponentCanWinTB`
    - `playerCanWinMatch = matchNotYetDecided && ((isMatchTiebreak && playerCanWinTB) || (!isMatchTiebreak && playerCanWinTB && (playerSets + 1 >= setsToWin)))`
    - `opponentCanWinMatch = matchNotYetDecided && ((isMatchTiebreak && opponentCanWinTB) || (!isMatchTiebreak && opponentCanWinTB && (opponentSets + 1 >= setsToWin)))`
  - **Counting vs Display:** Every opportunity counter increments independently from these booleans (so a single point can count as Break Point, Set Point, AND Match Point). Single-badge UI display uses priority `MATCH_POINT > SET_POINT > BREAK_POINT > BREAK_POINT_AGAINST > NO_AD_DECIDING`. High-leverage set $H$ follows `analytics-measurement-contract.md` §3.4 (`L275`), gated on $|H| \ge 10 \land |L| \ge 10$.

### 2.5 `Classification` Polarity & Winner-Only `shotType`
- **Verified in `ScoringInterface.tsx:349-369, 1348-1350`, `matchStore.ts:534-540`, `types.ts:113, 119-127`:**
  - `ScoringInterface` emits 4 strings (`ACE`, `WINNER`, `FORCED_ERROR`, `UNFORCED_ERROR`) with `ACE` gated on `winner === server`. `types.ts` also defines legacy `DOUBLE_FAULT`, `OPPONENT_WINNER`, `OPPONENT_FORCED_ERROR`.
  - **Polarity resolution:**
    - `ACE` + `winner === server` → `PLAYER_ACE` (`server === 'PLAYER'`) / `OPPONENT_ACE` (`server === 'OPPONENT'`); if `winner !== server` → `UNKNOWN` (`integrity.invalidAces++`).
    - `WINNER` → `PLAYER_WINNER` (`winner === 'PLAYER'`) / `OPPONENT_WINNER` (`winner === 'OPPONENT'`).
    - `OPPONENT_WINNER` → `OPPONENT_WINNER` if `winner === 'OPPONENT'`; else `UNKNOWN` (`integrity.anomalies++`).
    - `FORCED_ERROR` → `FORCED_ERROR_DRAWN` (`winner === 'PLAYER'`) / `FORCED_ERROR_CONCEDED` (`winner === 'OPPONENT'`).
    - `OPPONENT_FORCED_ERROR` → `FORCED_ERROR_DRAWN` (`winner === 'PLAYER'`) / `FORCED_ERROR_CONCEDED` (`winner === 'OPPONENT'`, keeping `winner` authoritative).
    - `UNFORCED_ERROR` → `PLAYER_UNFORCED_ERROR` (`winner === 'OPPONENT'`) / `OPPONENT_UNFORCED_ERROR` (`winner === 'PLAYER'`).
    - `DOUBLE_FAULT` + `winner !== server` → `PLAYER_DOUBLE_FAULT` (`server === 'PLAYER'`) / `OPPONENT_DOUBLE_FAULT` (`server === 'OPPONENT'`); if `winner === server` → `UNKNOWN`. *(Only display DF rows in UI when `playerDoubleFaults + opponentDoubleFaults > 0`.)*
    - Unknown/missing → `UNKNOWN` (counted in $N_{\text{total}}$, excluded from $N_{\text{classified}}$).
  - **Winner-only `shotType`:**
    - Accept the 9 UI strings (`FOREHAND`, `BACKHAND`, `FOREHAND_SLICE`, `BACKHAND_SLICE`, `FOREHAND_VOLLEY`, `BACKHAND_VOLLEY`, `OVERHEAD`, `DROP_SHOT`, `LOB`) + 4 legacy `types.ts` strings (`SERVE`, `VOLLEY`, `SLICE`, `OTHER`). Map unrecognized non-empty strings to `OTHER`; missing/empty to `UNTAGGED`.
    - Compute shot breakdowns **strictly** on `PLAYER_WINNER` (and optionally `OPPONENT_WINNER`) using dual denominator `N_winners_tagged` (with coverage caption when `< totalWinners`). **Prohibited** on errors.

### 2.6 Flag & Note Contract Reconciliation
- Fix the `FlaggedPointsSummary.tsx:55` and `NotesLog.tsx:66-70` bugs inside `src/lib/analytics/notes.ts`:
  - Parse `DBPoint.flags` safely in `try/catch` + `Array.isArray` + allowlist `('IMPORTANT' | 'CRITICAL' | 'WORTH_REVIEWING' | 'SYSTEM_DETECTED')`. Count each flag type independently; never merge `SYSTEM_DETECTED` into `CRITICAL`, and never treat `isCritical === 1` as `CRITICAL` count.
  - Resolve `DBNote` with `scope === 'GAME'` via `scopeRefId === game.id` to exact `(setNumber, gameNumber)` and `scope === 'POINT'` to exact `(setNumber, gameNumber, pointNumber)` instead of hardcoding `Game 1, Point 1`.

---

## 3. Privacy, Player Separation & Route Safety

### 3.1 Shared-Browser Player Separation (Without Fake Auth)
- `MatchSetupForm.tsx:24-26` stores free-text `playerName` per match without locking to `useProfileStore`. Multiple people can record matches on one browser (`SEC-009`).
- **Mechanism:** Pure cohort filter (`extractPlayerCohorts`) keyed by `normalizePlayerKey(name) = name.trim().replace(/\s+/g, ' ').toLowerCase()`.
  - If `cohorts.length > 1`, `/data` defaults to the cohort matching `profile?.name` (if any), else the cohort of the most recent match — **never** silently blending distinct players' W-L or Serve% together.
  - Provide an explicit `"Player on this browser"` selector with each player cohort + `"All local matches"` and plain-language local-storage notice (no login/account illusions per `SECURITY_POLICY.md §3`).
  - Opponent Head-to-Head groups `opponentName` with the same `normalizePlayerKey` within the selected cohort.

### 3.2 Junior Privacy & `formatDisplayName` (`ebe389b`)
- `src/lib/privacy.ts:3-20` (commit `ebe389b`) makes `formatDisplayName` rely solely on `hasEligibleAdultAge(profile.age)` (`Number.isInteger(age) && age >= 18 && age <= 99`); `localStorage` `parentConsent` never unredacts names.
- Define a shared display helper for `/data` and `/data/[matchId]`:
  ```ts
  export function formatAnalyticsPlayerName(
    rawName: string,
    profile: Pick<PlayerProfile, 'name' | 'age'> | null | undefined,
    fallback = 'Player',
  ): string {
    const cleaned = rawName.trim();
    if (!cleaned) return fallback;
    const isVerifiedLocalAdultSelf =
      Boolean(profile) &&
      hasEligibleAdultAge(profile?.age) &&
      normalizePlayerKey(cleaned) === normalizePlayerKey(profile?.name);
    return formatDisplayName({
      name: cleaned,
      age: isVerifiedLocalAdultSelf ? profile?.age : undefined,
    });
  }
  ```
  - **Player name:** Full name is shown **only** when a local profile has an eligible adult age (`18..99`) **and** `normalizePlayerKey(match.playerName) === normalizePlayerKey(profile.name)`. If profile is minor, unknown/missing, or viewing another player's cohort on a shared device, it fails closed to `"First L."`.
  - **Opponent name:** Apply `formatDisplayName({ name: cleanedOpponent, age: undefined })` whenever `!hasEligibleAdultAge(profile?.age)` (or always apply `formatDisplayName({ name: cleanedOpponent, age: undefined })` if `!isVerifiedLocalAdultSelf`), falling back to `'Opponent'` when blank.
  - Never display `profile.location`, `parentEmail`, or sharing/claim/recruiting status on `/data` or `/data/[matchId]`.

### 3.3 `[matchId]` Param Validation & XSS-Safe Rendering
- **Next.js 16 Route Contract:** Per `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/dynamic-routes.md`, `params` is a `Promise<{ matchId: string }>`. `src/app/data/[matchId]/page.tsx` can be a Server Component awaiting `params` (`PageProps<'/data/[matchId]'>`) and passing `rawMatchId={matchId}` to a `'use client'` `<MatchDetailView />` (or `'use client'` using `React.use(params)`).
- **Links:** Every link to `/data/[matchId]` MUST wrap `encodeURIComponent(match.id)`.
- **`validateMatchIdParam(raw)` rules:**
  1. `typeof raw === 'string'`; `try { decoded = decodeURIComponent(raw); } catch { return null; }`.
  2. Reject leading/trailing whitespace differences (`decoded !== decoded.trim()`), empty strings, or `length > 128`.
  3. Require safe identifier pattern `/^[A-Za-z0-9._:-]{1,128}$/` and explicitly reject `'..'`, `'/'`, `'\\'`, whitespace, and control chars.
- **Invalid / Missing Match Behavior:** Render an accessible `"Match not found on this device"` notice with links back to `/data` and `/gametime`. **Never** echo `rawMatchId` into the UI or error banners (`SECURITY_POLICY.md §1`).
- **XSS-Safe Rendering:** Render `playerName`, `opponentName`, `surface`, `format`, `DBPoint.note`, and `DBNote.text` strictly as React JSX text nodes. Strip non-printable ASCII control chars (preserving `\n` for multiline notes rendered in `<p className="whitespace-pre-wrap break-words">`). Zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `new Function`. Apply `overflow-wrap: anywhere` / `min-w-0` so adversarial long strings cannot break mobile 375px layout.

### 3.4 Route Containment & Post-Match Entry Decision
- **`/dashboard/match/[matchId]`:** **Remains disabled (`UnavailableView`)** per ADR-010 and `SEC-006`.
- **`src/app/page.tsx` (Home):** **Keep read-only and untouched** — `DESIGN_SYSTEM.md` (`L30`) mandates *"Keep Home activity read only and omit player identifiers."*
- **`src/components/gametime/ScoringInterface.tsx` (Finished State):** **Link to `/data/${encodeURIComponent(matchId)}` here.**
  - On the `phase === 'FINISHED'` view (`L1068-1089`, when `matchId` is valid), add a secondary `<Link href={`/data/${encodeURIComponent(matchId)}`} className="ce-secondary ce-action w-full">View match analytics</Link>` alongside `"Finish Match & Save"` and `"Undo Last Point"`.
  - In `MatchCompletionModal` (`L799-824`), replace the dead `// Future: navigate to /recap/:matchId` comment (`L1036`) by offering `"View match analytics"` as a `<Link href={`/data/${encodeURIComponent(matchId)}`} onClick={() => { setShowCompletionModal(false); resetMatch(); }}>` so IndexedDB stays saved while transient `matchStore` state resets cleanly for the next match.
- **`src/components/Navigation.tsx`:** Update `L71` `aria-current` check so `/data/[matchId]` keeps `"My Tennis"` highlighted (`pathname === href || (href !== "/" && pathname.startsWith(`${href}/`))`).

---

## 4. Disjoint Writer Ownership, Sequencing & Verification Gates

### 4.1 Ownership Matrix (Strict Single-Writer per Path)

| Track / Owner | Model Tier | Owned Paths (Exclusive Write) | Strictly Forbidden Paths |
| --- | --- | --- | --- |
| **Step 0: UI/UX Spec** (`courtedge-ui-ux`) | `inherit` | Design spec only (message/artifact) — zero `src/` edits | All `src/` files |
| **Track A: Analytics** (`courtedge-data-analytics`) | `inherit` | `src/lib/analytics/*` (`types.ts`, `rules.ts`, `stats.ts`, `outcome.ts`, `replay.ts`, `notes.ts`, `matchMetrics.ts`, `careerMetrics.ts`, `loader.ts`, `index.ts`) | `src/lib/db.ts`, `src/stores/matchStore.ts`, `src/models/types.ts`, `src/lib/privacy.ts`, `src/app/**`, `src/components/**` |
| **Track B: Frontend** (`courtedge-frontend`) | `inherit` | `src/app/data/page.tsx`, `src/app/data/[matchId]/page.tsx`, `src/components/data/**`, `src/app/globals.css` (`.ce-data-*` scoped classes only) | `src/lib/analytics/*`, `src/stores/*`, `src/lib/db.ts`, `src/app/page.tsx`, `src/app/dashboard/**` |
| **Track C: QA Tests** (`courtedge-qa`) | `pro` (for replay/scoring-parity tests); `flash` (build/lint/browser) | `tests/analytics.test.mjs`, `package.json` (`"test"` script line only) | `src/**` |
| **Step 3: Integration** (`courtedge-frontend`, serialized after Tracks A+B+C) | `inherit` | `src/components/gametime/ScoringInterface.tsx` (finished view link/modal only), `src/components/Navigation.tsx` (`aria-current` prefix check only) | `matchStore.ts`, `db.ts`, `page.tsx`, `dashboard/**` |

### 4.2 Execution Sequencing & Gates

1. **Phase 2.0 (Parallel Spec):**
   - Tech Lead spec (this message) + `courtedge-ui-ux` Precision Athletic layout/density/contrast spec for `/data` and `/data/[matchId]`.
2. **Phase 2.1 (Analytics Foundation — Single Writer):**
   - `courtedge-data-analytics` implements `src/lib/analytics/*` against this contract.
3. **Phase 2.2 (Parallel Disjoint Tracks once `src/lib/analytics/index.ts` & `types.ts` are frozen):**
   - **Writer 1 (`courtedge-qa`, `Model: "pro"`):** Writes `tests/analytics.test.mjs` + updates `package.json` `"test"` script explicitly naming `tests/analytics.test.mjs` (covering natural completion, forfeits, `CANCEL`, `DBSet.tiebreak` undo bug, `DBPoint.server` vs `DBGame.server` tiebreak switch, non-mutually-exclusive BP/SP/MP, No-Ad, custom `targetGames` / `tbTarget = 1`, classification polarity + invalid Aces/DF, shot-type dual denominators, Wilson CIs, cohorts, flags/notes, `validateMatchIdParam`, and parity against `matchStore.ts`).
   - **Writer 2 (`courtedge-frontend`, `Model: "inherit"`):** Replaces `src/app/data/page.tsx`, builds `src/app/data/[matchId]/page.tsx` + `src/components/data/**` + Precision Athletic `.ce-data-*` styles in `src/app/globals.css` (dark + light tokens, `tabular-nums`, mobile 375px + desktop 1440px, loading/empty/error/partial-log states).
4. **Phase 2.3 (Sequential Integration — Single Writer Lock):**
   - `courtedge-frontend` applies the minimal `ScoringInterface.tsx` finished-state link and `Navigation.tsx` active-route check.
5. **Phase 2.4 (Mandatory Review & Verification Gates):**
   - **`courtedge-security` (`Model: "pro"`):** Reviews `loader.ts`, `[matchId]` validation, `formatAnalyticsPlayerName` / junior redaction, shared-browser cohort boundary, XSS text rendering, `/dashboard/match/[matchId]` remaining `UnavailableView`, and `npm.cmd run security:check -- --require-build`.
   - **`courtedge-tech-lead` (`Model: "pro"`):** Final architectural & `ScoringInterface.tsx` / `replay.ts` parity sign-off.
   - **`courtedge-qa` (`Model: "flash"` + `browser`):** Verifies `npx tsc --noEmit --incremental false` (0 errors), `npm.cmd run lint` (0 errors/0 warnings), `npm.cmd test`, `npx next build --webpack`, `npm.cmd run security:check -- --require-build`, and live browser checks at `375, 390, 768, 1024, 1440px` in dark & light themes with synthetic data (empty DB, cohort switcher, junior-redacted name, invalid `[matchId]`, finished match → `/data/[matchId]`).
