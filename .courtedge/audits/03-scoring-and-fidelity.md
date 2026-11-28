# Recovered Antigravity report

- Baseline checkout: `5071aa5`
- Parent conversation: `3ee7812e-0818-426c-a40f-4f2b121846fa`
- Specialist conversation: `963d4dfd-49a8-4fc3-8334-a26ff0f8fca4`
- Saved message: `0a7ee26e-56b8-442c-830e-479915096e7b.json`
- Saved timestamp: `2026-11-27T22:02:02.236524100Z`

Historical specialist output. Assertions, citations, and proposals retain their original status. See the [archive index](README.md) for corroboration and outstanding work.

---

# CourtEdge Scoring Engine & Data Fidelity Audit (Read-Only)

Audited `matchStore.ts`, `ScoringInterface.tsx`, `types.ts`, `db.ts`, `useLiveMatch.ts`, `MatchSetupForm.tsx`, `ConflictResolutionUI.tsx`, `GuestMatchTransferUI.tsx`, `PlayByPlayTimeline.tsx`, `PressurePrompt.tsx`, `FlaggedPointsSummary.tsx`, `FinishMatchModal.tsx`, `NotesPanel.tsx`, `NotesLog.tsx`, `SyncIndicator.tsx`, and related routes (`/gametime`, `/live-score/[matchId]`, `/live-view/[matchId]`, `/claim-match`, `/dashboard/match/[matchId]`, `/api/share/teaser`, `MatchShareModal.tsx`, `MatchShareQR.tsx`) against real tennis rules, PRD Sections 4.1, 11–20, 23–24, and Phase 2 analytics requirements.

---

## 1. Tennis Scoring Rules & State Integrity Findings (`matchStore.ts`, `ScoringInterface.tsx`, `db.ts`)

### P0 — Critical Scoring & State Corruption Bugs

1. **Ad-Deuce Crash-Recovery Desync (`matchStore.ts:618-648` vs `1403-1448`):**
   - `confirmPoint()` treats `score.playerPoints` / `score.opponentPoints` as unbounded monotonic integers (`3→4→5...`) and ignores `score.isDeuce` and `score.advantage`.
   - `recoverActiveMatch()` instead caps `playerPoints` / `opponentPoints` at `3` and tracks deuce/ad solely via `isDeuce` + `advantage`.
   - **Failure scenario:** Resume/reload a match at **Ad-In** (`playerPoints: 3, opponentPoints: 3, isDeuce: false, advantage: 'PLAYER'`). Next point in `confirmPoint()`: if Player wins, `p=4, o=3` sets `advantage = 'PLAYER'` again instead of winning the game (requires 2 points from Ad!); if Opponent wins, `p=3, o=4` flips straight to **Ad-Out**, skipping Deuce.

2. **`detectPressureContext()` False Positives at Deuce & Silent Failures in No-Ad / Pro Sets / Fast4 (`matchStore.ts:303-355`):**
   - **Ad Deuce bug (`L317-323`):** `(pp >= 3 && pp > op) || pp >= 4` is `true` whenever `pp >= 4`, even when `pp === op` (`4-4`, `5-5`, i.e., Deuce after an Ad)! At `5-4` games and `4-4` Deuce, both `playerOnSetPoint` and `opponentOnSetPoint` / `BREAK_POINT_AGAINST` falsely fire even though neither player can win the game on that point.
   - **No-Ad missing Deciding Point (`L317-323`):** At `3-3` (`40-40` sudden-death Deciding Point in `'no-ad'`), both `playerCanWinGame` and `opponentCanWinGame` return `false`, so Break Point, Set Point, and Match Point prompts NEVER fire on a No-Ad deciding point.
   - **Hardcoded 6-game threshold (`L325-326`):** `playerGames >= 5` ignores `targetGames`. An 8-game Pro Set fires false `SET_POINT` / `MATCH_POINT` at `5-4`, `6-4`, `6-5`; a 4-game short set (Fast4) NEVER fires `SET_POINT` / `MATCH_POINT` at `3-0`, `3-1`, `3-2`.

3. **8-Game Pro Set & Custom Formats Broken by `getSetsToWin()` (`matchStore.ts:200-211`):**
   - `getSetsToWin(format)` parses the first integer in any custom format string as total *sets* (`Math.ceil(totalSets / 2)`).
   - **Failure scenario:** Entering `"8-game pro set"` (or `"12 game pro set"` / `"4 game short set"`) sets `targetGames = 8` via `parseTargetGames()`, **but `getSetsToWin("8-game pro set")` returns `Math.ceil(8 / 2) = 4` sets to win (Best of 7 sets)!** Winning the pro set 8–6 does not finish the match and instead starts Set 2 of 7.

4. **Tiebreak Trigger Fires at `5-5` in Standard 6-Game Sets (`matchStore.ts:717`):**
   - `const isTiedAtTrigger = (pg === og) && (pg === targetGames - 1 || pg === targetGames) && !score.isTiebreak;`
   - In standard `BEST_OF_1` / `BEST_OF_3` / `BEST_OF_5` (`targetGames = 6`), reaching **`5-5`** triggers `pendingDecision: 'SET_TIEBREAK'` and opens `DecisionModal` asking whether to play a tiebreak at 5–5.

5. **`thirdSetFormat` Ignored at Runtime & Corrupted on Recovery (`matchStore.ts:829-854`, `1385-1388`, `1460`):**
   - `confirmPoint()` (`L829-854`) never reads `setup.thirdSetFormat`; at `1-1` in `BEST_OF_3` (and even `2-2` in `BEST_OF_5`!) it always halts scoring with `pendingDecision: 'MATCH_TIEBREAK'`.
   - Conversely, `recoverActiveMatch()` (`L1385-1388`, `L1460`) determines `isMatchTiebreak` from `setup.thirdSetFormat === '10-point-match-tiebreak'` rather than persisted DB state, and `DBSet` / `DBGame` (`db.ts:21-39`) have no `tiebreakTargetPoints` column.
   - **Failure scenario:** User leaves default `thirdSetFormat: 'full-set'` in `MatchSetupForm`, chooses "Match Tiebreak (10 pts)" in `DecisionModal` at 1-1, then reloads or resumes after rain delay → `recoverActiveMatch` treats Set 3 as a **7-point** tiebreak (`L1460`). Conversely, if setup had `'10-point-match-tiebreak'` and user picked "Play Full Set" in the modal, recovery turns Set 3 into a 10-point tiebreak! Custom tiebreak point targets (e.g., 5-pt Fast4 or 12-pt) are also lost on reload.

6. **Undo / DB Desync Across Tiebreak Decisions, Set Completion, & Server Switch (`matchStore.ts:719-739`, `785-797`, `834-854`, `914-1002`, `1021-1035`, `1039-1108`, `1500`):**
   - **Orphaned Dexie rows after `DecisionModal`:** `confirmPoint` returns early before creating the next game/set when `pendingDecision` is set. `resolveSetTiebreakDecision` creates a `DBGame` (`L931`) and `resolveMatchTiebreakDecision` creates a `DBSet` + `DBGame` (`L969, L980`) **without recording `createdGameId` / `createdSetId` on the prior `UndoSnapshot`**. Undoing across that boundary leaves orphan winnerless `DBGame` / `DBSet` rows in Dexie, corrupting `recoverActiveMatch` (`L1348, L1369`). Also, `DecisionModal` (`ScoringInterface.tsx:490`) covers the screen (`z-50`), preventing Undo while it's open.
   - **Hardcoded `tiebreak: false` on Set-Win Undo (`L789`):** `undoSnapshot.previousSetData` hardcodes `tiebreak: false`. Undoing the winning point of a 10-point Match Tiebreak sets `DBSet.tiebreak = false` in Dexie.
   - **`setsPlayed` stale on set completion (`L792-800`):** `db.sets.update` writes `winner` and final games, but `state.setsPlayed` is not updated unless a new set begins (`L897`).
   - **`switchServer()` overwritten in tiebreaks & unpersisted (`L1021-1026`):** Mutates `score.currentServer` without updating `score.tiebreakFirstServer`, `DBGame.server`, or `undoStack`. On the next tiebreak point (`L606`), `tiebreakServerForPoint` reverts to `tiebreakFirstServer`; on recovery, `DBGame.server` reverts to the old server.
   - **No Redo, No Point Editing, Volatile Undo Stack (`L1500`):** `undoStack` lives in memory only and is cleared (`[]`) on `recoverActiveMatch`. PRD Section 17 (edit recent points, correct classifications, modify notes, post-submission edit + audit log) is unimplemented (`PlayByPlayTimeline` only expands/collapses).

7. **Forfeit / Retirement & Rain-Delay Suspension Bugs (`matchStore.ts:1110-1134`, `1164-1193`, `1269-1297`, `1476-1478`; `gametime/page.tsx:17-71`; `FinishMatchModal.tsx`):**
   - **Forfeit/Retirement winner lost in Dexie (`matchStore.ts:1120-1133`):** `finishMatch('PLAYER_FORFEIT' | 'OPPONENT_FORFEIT')` only sets `opponentSets`/`playerSets` in Zustand memory; `DBMatch` (`db.ts:5-19`) has no `winner` or `completionReason`, and `db.sets` retains incomplete set scores with `winner: undefined`. Also `FinishMatchModal` offers no normal "End Match Early" completion option, and clicking Undo on `FINISHED` after a forfeit leaves `DBMatch.status = 'COMPLETED'` while restoring `phase = 'PLAYING'`.
   - **Suspended Match Resume UI unreachable (`gametime/page.tsx:31, 68` vs `matchStore.ts:1287, 1476`):** `recoverActiveMatch()` filters for `status === 'suspended'` (`L1287`), automatically flips it back to `'IN_PROGRESS'` (`L1477`), and when none exist sets `phase = 'SETUP'` (`L1301`). Thus `GametimePage`'s `"Suspended Matches"` list (`phase === 'IDLE'`, `L68-125`) is bypassed on every page load/refresh, and a second suspended match is never selectable.
   - **0-pt active match wipe (`matchStore.ts:1269-1277`):** `recoverActiveMatch` marks every `IN_PROGRESS` match with 0 points as `'ABANDONED'` on mount (affecting any newly created match in another tab before point 1).

8. **Server Alternation, Changeovers & Missing Formats:**
   - **Verified working:** Regular game server alternation (`L707`), tiebreak 1-2-2-2 service rotation (`tiebreakServerForPoint`, `L281-289`), and post-tiebreak next-set server rule (`L709-711`: player who *received* first in the tiebreak serves first in game 1 of the next set) are mathematically correct.
   - **Buggy edge case:** On transition from Set 2 to a deciding Set 3 (`L834-854`), `showChangeEnds` is hardcoded `false` (`L849`) even when Set 2 had an odd number of games (e.g., `6-3` or `7-6`), dropping the end-of-set changeover banner. Also `manualChangeEnds()` (`L1028-1035`) toggles `currentServer` instead of court ends and isn't wired in UI.
   - **Missing tennis formats:** No UI presets or explicit rules for **8-Game Pro Set** (with choice of tiebreak at `7-7` vs `8-8`), **Fast4 / 4-game short sets** (4 games, no-ad, tiebreak at `3-3`, 5-pt sudden death tiebreak — currently `L599` hardcodes win-by-2), **custom tiebreak trigger game**, or **Grand Slam 5th-set 10-pt tiebreak at 6-6**.

---

## 2. Data Capture & Phase 2 Analytics Fidelity Gaps (`types.ts`, `db.ts`, `matchStore.ts`, `ScoringInterface.tsx`, `MatchSetupForm.tsx`, `PlayByPlayTimeline.tsx`)

1. **Missing Serve & Return Granularity:**
   - `DBPoint` (`db.ts:41-54`) and `Point` (`types.ts:106-117`) do **NOT** record `serveNumber` (1st vs 2nd serve), `firstServeIn`, or `isReturn` / `returnOutcome`.
   - **Phase 2 impact:** Impossible to calculate **1st Serve %**, **1st Serve Points Won %**, **2nd Serve Points Won %**, **1st vs 2nd Serve Return Points Won %**, or **Serve + 1** metrics.
   - **Double Faults are NOT recordable as a classification!** `PointClassification.DOUBLE_FAULT` (`types.ts:124`) is omitted from `CLASSIFICATIONS` in `ScoringInterface.tsx:281-286` (only `#DoubleFault` exists as a free-text quick tag in `QUICK_TAGS:25`).

2. **PRD Section 4.1 Violation ("Forgiving Data Collection" — No Skip / Unknown Support):**
   - `ScoringInterface.tsx` forces classification (`POINT_DETAIL`, `L1438-1472`) and shot type (`SHOT_DETAIL` on Winner, `L1475-1498`) with **no "Skip" / "Unknown"** button; `cancelPointDetail()` aborts the entire point.
   - `db.ts:48` declares `classification: string` (non-nullable), `matchStore.ts:157` requires `classification: PointClassification`, and `PointClassification` (`types.ts:119-127`) has no `UNKNOWN` / `NOT_RECORDED` value. Scorers who miss how a point ended must guess, polluting analytics.

3. **`PointClassification` Symmetry, Ambiguity & Type Drift:**
   - `ScoringInterface.tsx:281-286` shares the same 4 buttons (`ACE`, `WINNER`, `FORCED_ERROR`, `UNFORCED_ERROR`) for both winners (`L279`). `PointClassification.DOUBLE_FAULT`, `OPPONENT_WINNER`, and `OPPONENT_FORCED_ERROR` (`types.ts:124-126`) are **dead enum values** never emitted by UI.
   - When Opponent wins a point via `"Winner"`, it stores `winner: 'OPPONENT', classification: 'WINNER'` (not `OPPONENT_WINNER`). Any analytics query aggregating `classification === 'WINNER'` without filtering `winner === 'PLAYER'` mixes Player & Opponent winners.
   - `"Forced Error"` and `"Unforced Error"` have no actor qualifier in UI or summaries (`PlayByPlayTimeline.tsx:255-279`, `FlaggedPointsSummary.tsx:149`, `NotesLog.tsx:180`), causing `"Alex won point | Unforced Error"` confusion and frequent misattribution by courtside parents/friends.
   - `SHOT_TYPES` (`ScoringInterface.tsx:291-301`) uses `FOREHAND_SLICE`, `BACKHAND_SLICE`, `FOREHAND_VOLLEY`, `BACKHAND_VOLLEY`, `OVERHEAD`, `DROP_SHOT`, `LOB` — none of which exist in `Point['shotType']` (`types.ts:113`: `'FOREHAND' | 'BACKHAND' | 'SERVE' | 'VOLLEY' | 'SLICE' | 'OTHER'`), masked by `shotType?: string` in `matchStore.ts:157`.

4. **Pre-Match Setup Context Dropped Before Persistence (`MatchSetupForm.tsx` vs `types.ts` vs `db.ts`):**
   - PRD Section 12 & 23 require `location`, `venue`, `indoor/outdoor`, `weather`, `tournament/event`, `opponentUTR`, `startingCourtSide`, and `start/time-of-day`.
   - `Match` (`types.ts:73-85`) has `location` and `indoor` only; `MatchSetupForm.tsx` & `MatchSetup` capture **none** of `location`, `venue`, `indoor`, `weather`, `tournament`, `opponentUTR`, `startingCourtSide`, or `playerId`; `DBMatch` (`db.ts:5-19`) has columns for **none** of them (nor `targetGames`).

5. **Set Notes Missing, Match Duration Broken, & Timeline Cross-Game Sorting Bug:**
   - **Set Notes (PRD 16.3):** `'SET'` is absent from `NoteScopeLevel` (`types.ts:155`), `DBNote.scope` (`db.ts:60`), `matchStore.ts`, and `NotesPanel.tsx`.
   - **Match Duration (PRD 20):** `DBMatch` stores only `date` (setup timestamp) — no `startedAt`, `endedAt`, or `pausedDurationMs`. Computing duration via `DBPoint.timestamp` breaks completely across rain delays/suspensions.
   - **`PlayByPlayTimeline.tsx` Sorting & Display Bugs:**
     - `L60`: `db.games...sortBy("gameNumber")` interleaves Set 1 Game 1, Set 2 Game 1, etc. (because `gameNumber` resets per set).
     - `L171`: `timeline.sort((a, b) => b.pointNumber - a.pointNumber)` sorts across the *entire match* by per-game `pointNumber` (all Point 4s across all sets/games appear above all Point 1s!).
     - `L265-266`: Checks `"WORTH REVIEWING"` / `"SYSTEM DETECTED"` with spaces instead of `"WORTH_REVIEWING"` / `"SYSTEM_DETECTED"`, so those badges never get styled.
     - `NotesLog.tsx:64-73`: Hardcodes `gameNumber: 1, pointNumber: 1, winner: "PLAYER"` for all `GAME`/`POINT` notes in `db.notes`.
     - `FlaggedPointsSummary.tsx:55, 153-170`: Counts `SYSTEM_DETECTED` under `critical` but renders no badge for it in the log.
   - **Offline Sync Premature Auto-Clear (`SyncIndicator.tsx:46-50`, `matchStore.ts:1235-1255`):** `syncPendingMatches()` is a mock 200ms loop setting `synced: 1` with no backend upload, and `SyncIndicator` triggers it automatically *while the match is still `IN_PROGRESS`*, leaving subsequent points/notes/completion unsynced while `DBMatch.synced === 1`.

---

## 3. Multi-Contributor Conflict Resolution, Live Sync & Guest Claim Findings

1. **`ConflictResolutionUI.tsx` & Multi-Contributor Data Layer Missing:**
   - `ConflictResolutionUI.tsx` is **unused anywhere in `src/`**. `DBPoint` (`db.ts:41-54`) stores a single scalar `classification` with no `contributorId`, `isUncertain`, or `observations` table (despite `Observation` in `types.ts:137-144`).
   - Instead of preserving disagreements (PRD 14), `ScoringInterface.tsx:1005-1013` blindly calls `confirmPoint()` on `OBSERVER_CONFIRM_POINT`. Two contributors logging the same rally **double-score it as two consecutive points**; if Primary is mid-entry in `POINT_DETAIL` / `SHOT_DETAIL`, incoming `OBSERVER_CONFIRM_POINT` overwrites Primary's `pendingPoint*` state and aborts their entry. `OBSERVER_OBSERVATION` (`L1016`) only calls `console.log` and has no sender.
   - Inside `ConflictResolutionUI.tsx:42-47`, incrementing `activeConflictIdx` after `onResolve` skips conflicts if the parent filters resolved items out of `conflicts`.

2. **Live Co-Scorer Sync (`/live-score/[matchId]`) & Spectator (`/live-view/[matchId]`) Broken:**
   - **`useLiveMatch.ts` is unused dead mock code:** Never imported anywhere; uses a 1s `setTimeout`, empty rollback comments, and mismatched `ScorerRole` (`'PRIMARY' | 'SECONDARY'`).
   - **`/live-score/[matchId]` Catch-22 Deadlock (`live-score/[matchId]/page.tsx:73` vs `ScoringInterface.tsx:953`):** `LiveScorePage` renders `<ScoringInterface role="CO_SCORER" />` **without** hydrating `matchId` into `useMatchStore`. Because `useMatchStore.matchId` stays `null`, `ScoringInterface.tsx:953` (`if (!matchId) return;`) **never even opens `BroadcastChannel`**, leaving `/live-score/[matchId]` completely dead even across tabs on the same browser.
   - **Broken Token Auth (`live-score/[matchId]/page.tsx:24`, `live-view/[matchId]/page.tsx:30-38`, `MatchShareModal.tsx:19`):** `if (!token || token.length > 0)` evaluates `true` for *every* input (including missing/empty tokens). `MatchShareModal` hardcodes static `token="live_token"`.
   - **Same-Browser-Only `BroadcastChannel` + Ignored `REQUEST_STATE`:** Cross-device scoring/viewing doesn't exist (per ADR-003). Even on same-browser `/live-view/[matchId]`: Primary (`ScoringInterface.tsx:1004-1023`) does not handle `REQUEST_STATE`, `showChangeEnds` / `changeEndsReason` are missing from `SYNC_STATE`, Co-Scorer/Spectator `PlayByPlayTimeline` queries local `db.points` (empty on other devices), and `live-view` calling `recoverActiveMatch(matchId)` (`live-view/page.tsx:53`) can flip a `SUSPENDED` match to `IN_PROGRESS` (`matchStore.ts:1476`) or overwrite `phase` to `'SETUP'` (`L1301`). Also `ManualSwitchButton` (`ScoringInterface.tsx:1366`) is exposed to `OBSERVER`/`CO_SCORER`.

3. **Guest Claim Flow & Match Dashboard Completely Stubbed (`GuestMatchTransferUI.tsx`, `claim-match/page.tsx`, `dashboard/match/[matchId]/page.tsx`):**
   - `GuestMatchTransferUI.tsx:26-39`: Generates a random client-side 6-char code after `1000ms`; **never reads or uploads Dexie match/set/game/point/note rows**. QR code (`L75, L103`) links to `/claim-match` without the code; UI text cites non-existent `courtedge.app/claim` (`L111`).
   - `claim-match/page.tsx:24-36`: Accepts *any* 6 characters after `1500ms`, writes nothing to Dexie, and calls `router.push("/dashboard")` — which **404s** (no `src/app/dashboard/page.tsx` exists).
   - `dashboard/match/[matchId]/page.tsx:18-26, 82, 90`: Hardcoded `"Roger"` vs `"Rafa"` mock data; displays `playerPoints * 15` (renders **`45`** instead of **`40`** for `playerPoints = 3`).
   - `ScoringInterface.tsx:1080-1084`: Match completion `"Save & View Recap"` just calls `resetMatch()` back to `"New Match"` setup (`// Future: navigate to /recap/:matchId`).

---

## 4. Recommended Remediation Priority (Pre-Phase 2 Blocker List)
1. **Before writing Phase 2 analytics:** Fix `PointClassification` attribution + add `DOUBLE_FAULT`, `SKIP`/`UNKNOWN` (nullable/unknown classification & shotType), `serveNumber` (`1 | 2`), `isReturn`, `DBMatch` context (`location`, `indoor`, `weather`, `tournament`, `opponentUTR`, `startedAt`/`endedAt`, `winner`, `completionReason`), and `DBNote` `'SET'` scope — otherwise Phase 2 (`src/app/data`) will aggregate ambiguous/incomplete/corrupted data.
2. **Immediate Scoring Engine fixes (`matchStore.ts`):** Fix `recoverActiveMatch` ad-deuce replay & `pendingDecision` recovery, `getSetsToWin` custom format bug, `5-5` false tiebreak trigger, `detectPressureContext` (deuce/no-ad/targetGames), `thirdSetFormat` enforcement & `tiebreakTargetPoints` persistence, `DecisionModal` undo orphan cleanup + `previousSetData.tiebreak` bug, `GametimePage` suspended match flow, and `PlayByPlayTimeline` `(setNumber, gameNumber, pointNumber)` sort.
3. **Sync & Claim architecture:** Fix `/live-score/[matchId]` `matchId` hydration & `REQUEST_STATE` handling in short term, and design backend persistence/auth before exposing multi-device QR co-scoring, conflict resolution, or `/claim-match` to users.
