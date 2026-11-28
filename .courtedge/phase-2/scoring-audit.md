# CourtEdge Scoring & Persistence Ground-Truth Contract (Phase 2 Analytics Audit)

**Scope:** Read-only verification of `src/lib/db.ts`, `src/models/types.ts`, `src/stores/matchStore.ts`, `src/components/gametime/ScoringInterface.tsx`, `src/components/gametime/PlayByPlayTimeline.tsx`, `src/components/gametime/FlaggedPointsSummary.tsx`, and `tests/scoring.test.mjs`. No files were modified.

---

## 1. Match Completion & Result Semantics

### A. Status & Result Matrix (`DBMatch`)

| Match Outcome / State | `DBMatch.status` | `DBMatch.completionReason` | `DBMatch.winner` | Persisted `DBSet` / `DBGame` / `DBPoint` State | Analytics Inclusion Rule |
|---|---|---|---|---|---|
| **Natural `COMPLETED`** (`confirmPoint`, `matchStore.ts:813-816`) | `'COMPLETED'` | **`undefined`** *(not written!)* | **`undefined`** *(not written!)* | Final `DBSet` has `winner`, `playerGames`, `opponentGames`, `tiebreak`; completed `DBGame`s have `winner` | **Include** in W/L, sets, games, points. Must infer `winner` & `completionReason: 'COMPLETED'` (see §1.B) |
| **Manual/Co-Scorer `COMPLETED`** (`finishMatch('COMPLETED')` via `ScoringInterface.tsx:934`) | `'COMPLETED'` | `'COMPLETED'` | `'PLAYER' \| 'OPPONENT' \| undefined` (`undefined` if sets tied) | Played rows only; active set/game may lack `winner` | **Include** in point/game stats; count in W/L only if `winner` (or set lead) is defined |
| **`PLAYER_FORFEIT`** (`finishMatch('PLAYER_FORFEIT')`, `matchStore.ts:1178-1209`) | `'COMPLETED'` | `'PLAYER_FORFEIT'` | `'OPPONENT'` | **Only actually played** sets/games/points exist; no synthetic sets written | **Count as Loss** (`winner: 'OPPONENT'`). Never recompute winner from `DBSet.winner`! Show played scoreline + `"Ret."` / `"Forfeit"` |
| **`OPPONENT_FORFEIT`** (`finishMatch('OPPONENT_FORFEIT')`, `matchStore.ts:1178-1209`) | `'COMPLETED'` | `'OPPONENT_FORFEIT'` | `'PLAYER'` | **Only actually played** sets/games/points exist; no synthetic sets written | **Count as Win** (`winner: 'PLAYER'`). Never recompute winner from `DBSet.winner`! Show played scoreline + `"Ret."` / `"Forfeit"` |
| **`CANCEL`** (`finishMatch('CANCEL')`, `matchStore.ts:1164-1176`) | `'ABANDONED'` | `'CANCEL'` | `undefined` | Played rows remain in Dexie (`DBSet`/`DBGame`/`DBPoint`/`DBNote`) | **Exclude** from official W/L & Win%; exclude from completed-match aggregates |
| **`SUSPENDED`** (`suspendMatch`, `matchStore.ts:1240-1269`) | `'SUSPENDED'` | `undefined` | `undefined` | Partial sets/games/points; active set/game lacks `winner` | **Exclude** from W/L until resumed & completed (resuming flips back to `'IN_PROGRESS'` at `1499-1501`) |
| **`IN_PROGRESS`** (`confirmSetup`, `matchStore.ts:456-470`) | `'IN_PROGRESS'` *(legacy: `'in_progress'` / `'in-progress'` seen in `1326`)* | `undefined` | `undefined` | Partial sets/games/points | **Exclude** from completed W/L |

### B. Critical Persistence Finding: Natural Completion Also Omits `winner` & `completionReason`
- In `confirmPoint` (`matchStore.ts:813-816`), natural completion ONLY executes `db.matches.update(matchId!, { status: 'COMPLETED' })`.
- On `phase === 'FINISHED'`, the primary scorer clicks `"Finish Match & Save"` → `MatchCompletionModal` `"Done"`, which calls `resetMatch()` (`ScoringInterface.tsx:1033-1035`), **not** `finishMatch('COMPLETED')`. Only co-scorer approval (`ScoringInterface.tsx:934`) calls `finishMatch('COMPLETED')`.
- **Consequence:** **Both** legacy matches AND current naturally-completed matches lack `DBMatch.winner` and `DBMatch.completionReason`.

### C. Deterministic Winner & Set-Score Inference Algorithm (Legacy + Natural `COMPLETED`)
1. **Normalize status:** Match `status.toUpperCase().replace('-', '_')`. If `'ABANDONED'` → `{ winner: undefined, completionReason: 'CANCEL' }`. If `'IN_PROGRESS'` or `'SUSPENDED'` → `{ winner: undefined }`.
2. **Reconstruct each `DBSet` score from child records** (per §2.A, never trusting `DBSet.playerGames`/`opponentGames` blindly if games/points disagree).
3. **If `DBMatch.status === 'COMPLETED'` and `DBMatch.winner` is present:**
   - **Canonical winner = `DBMatch.winner`** (mandatory for `PLAYER_FORFEIT` / `OPPONENT_FORFEIT`, where played `DBSet`s might show Player ahead e.g. `1-0` before retiring!).
   - If `DBMatch.completionReason` is `undefined`: infer `'COMPLETED'` if `(playerSetsWon >= setsToWin || opponentSetsWon >= setsToWin)`, otherwise leave as `'COMPLETED'` (legacy unknown completion) or flag as inferred.
4. **If `DBMatch.status === 'COMPLETED'` and `DBMatch.winner === undefined`:**
   - Count `playerSetsWon` and `opponentSetsWon` using each `DBSet`'s resolved winner (`set.winner` → else derived from reconstructed game totals/tiebreak winner).
   - If `playerSetsWon > opponentSetsWon` → `winner = 'PLAYER'`.
   - If `opponentSetsWon > playerSetsWon` → `winner = 'OPPONENT'`.
   - If `playerSetsWon === opponentSetsWon` (e.g., manual early completion on a tie) → `winner = undefined` (**never** use `playerSets > opponentSets ? 'PLAYER' : 'OPPONENT'` like `ScoringInterface.tsx:764, 1055`, which awards `'OPPONENT'` on `0-0` or `1-1`!).
   - Infer `completionReason = 'COMPLETED'`.

---

## 2. Set, Game & Tiebreak Relationships

### A. Truth Hierarchy (`DBSet` vs `DBGame` vs `DBPoint`)
- **Current write path (`matchStore.ts:691, 731, 799-804`):** `DBGame.winner` and `DBSet.playerGames`/`opponentGames` update after each completed game; `DBSet.winner` and `DBSet.tiebreak` update when the set finishes.
- **Why `DBSet` fields CANNOT be sole ground truth:**
  1. **Legacy & interrupted writes (`tests/scoring.test.mjs:222-231`, `matchStore.ts:1412-1413`):** Historical/interrupted `IN_PROGRESS` or `SUSPENDED` rows can have stale `DBSet.playerGames = 0, opponentGames = 0` while completed `DBGame` rows already carry `winner`.
  2. **Confirmed Undo Bug on Set Tiebreak (`matchStore.ts:724-730, 1118-1120`):** When a set tiebreak ends, `undoSnapshot.previousSetData` saves `tiebreak: Boolean(score.isMatchTiebreak)` — which is **`false`** for an ordinary set tiebreak! Undoing the winning point of a 7-pt set tiebreak sets `DBSet.tiebreak = false` in Dexie even though `resolveSetTiebreakDecision(true)` set `true` at `960` and the tiebreak `DBGame` (`isTiebreak: true`) is still active!
- **Canonical Set & Game Reconstruction Order:**
  1. For each `DBGame` in a set, derive `gameWinner`: `game.winner` if present; otherwise replay its `DBPoint`s (if finished by rule). Note trailing `DBGame`s with `0` points and `winner: undefined` (created at `760-768`, `881-889`, `1364-1371`) are empty active/unplayed games.
  2. Compute `playerGames` / `opponentGames` from completed `DBGame` winners in that set (`recoverActiveMatch:1412-1413`), falling back to `DBSet.playerGames`/`opponentGames` only if no `DBGame` rows exist.
  3. Derive tiebreak flags per game (`matchStore.ts:1443-1446`):
     - `isTiebreak = Boolean(game.isTiebreak)`
     - `isMatchTiebreak = isTiebreak && (game.isMatchTiebreak ?? (set.tiebreak && game.gameNumber === 1))`
     - `tiebreakTargetPoints = isTiebreak ? (game.tiebreakTargetPoints ?? (isMatchTiebreak ? 10 : 7)) : undefined`
  4. Derive `setWinner`: `set.winner` if present; else if any game in the set with `isTiebreak` has a `winner` → that `game.winner`; else if `(pg >= targetGames || og >= targetGames) && Math.abs(pg - og) >= 2` → `pg > og ? 'PLAYER' : 'OPPONENT'`.

### B. Ordinary Set Tiebreaks vs 10-Point Match Tiebreaks (Analytics Standard)
- **Persistence behavior (`matchStore.ts:693-694, 799-804, 984-1048`):**
  - **Ordinary Set Tiebreak:** Played as `gameNumber = 2 * targetGames + 1` (e.g., Game 13 at `6-6`) inside the existing `DBSet`. Completing it increments `playerGames`/`opponentGames` from `6-6` to `7-6` or `6-7`.
  - **10-Point Match Tiebreak:** Played in its own deciding `DBSet` (`setNumber = 3` in Bo3 or `5` in Bo5) containing a single `DBGame` (`gameNumber: 1, isTiebreak: true, isMatchTiebreak: true, tiebreakTargetPoints: 10` or custom `1..99`). Completing it writes **`DBSet.playerGames: 1, opponentGames: 0`** (or `0, 1`)!
- **Tennis Analytics Recommendation (ATP / WTA / ITF / USTA / UTR Standard):**
  1. **10-Point Match Tiebreak (`isMatchTiebreak === true`) MUST NOT count as a normal game in "Games Won / Lost" or Game Win %.**
     - Count it as **1 Deciding Set Won/Lost** and **1 Match Tiebreak Won/Lost** (separately or under Tiebreaks Won/Lost).
     - Include all its points in **Total Points, Service Points, Return Points, Aces, Winners, UEs, FEs**.
     - Render set scoreline using point score `[10-7]`, **never** `1-0`. (Using `DBSet.playerGames = 1` would corrupt Games Won/Lost and Game Win %.)
  2. **Ordinary Set Tiebreak (`isTiebreak === true && !isMatchTiebreak`):**
     - **Include** the deciding `7th` game in **Set Scoreline (`7-6(4)`)** and **Total Games Won / Lost** (matching `DBSet` and standard ATP/WTA box scores).
     - **Exclude ALL tiebreaks (`isTiebreak === true`)** from **Service Games Played/Held, Return Games Played/Broken, Hold %, Break %, and Break Point opportunities/saved/converted**, because service alternates every 2 points (no single server holds or is broken).

### C. `switchServer` vs `DBGame.server` vs `DBPoint.server` (`matchStore.ts:1067-1084`)
- **Standard (non-tiebreak) game:**
  - `switchServer()` updates `score.currentServer` AND `DBGame.server` (`1072-1075`).
  - **Crucial:** Existing `DBPoint` rows already committed in that game **retain their original `DBPoint.server`**; only subsequent points get the switched server (`584`).
- **Tiebreak / Match Tiebreak (`score.isTiebreak === true`):**
  - `switchServer()` intentionally preserves `DBGame.server = score.tiebreakFirstServer ?? currentServer` (`1072-1074`, ADR-009) and ONLY toggles `score.currentServer` without updating `tiebreakFirstServer`.
  - On the very next point, `DBPoint.server` records that overridden server, and then `confirmPoint` (`615-618`) recomputes the next point's server via `tiebreakServerForPoint(totalTBPointsAfter, tiebreakFirstServer)` anchored to the preserved opener! (`DBGame.server` never rotates for points `2..N` of a tiebreak.)
  - *(Note: pressing `switchServer()` at `0-0` before point 1 of a tiebreak preserves the original `DBGame.server` as `tiebreakFirstServer`, causing point 1 and point 2 to share the switched server.)*
- **Mandatory Analytics Rule:**
  - **Point-level stats** (Service/Return Points Won, Aces, DFs, Break Points, Serve-Point Pressure) **MUST ALWAYS use `DBPoint.server`**, NEVER `DBGame.server`.
  - Use `DBGame.server` in a tiebreak **only** as opener metadata (`tiebreakFirstServer`), and in a standard game for Hold/Break attribution (noting mid-game `switchServer()` calls can produce mixed `DBPoint.server` values within a single standard `DBGame`).

---

## 3. Chronological Ordering & Replay Reconstruction

### A. Canonical Sort Keys
Every `DBPoint.pointNumber` is **1-based per `gameId`** (`matchStore.ts:583`, resetting to `0` on every game transition), and every `DBGame.gameNumber` is **1-based per `setId`** (`885, 1008`, resetting to `1` on every set transition).
- **Why global `pointNumber` breaks:** `Set 1 Game 1 Pt 1`, `Set 1 Game 2 Pt 1`, and `Set 2 Game 1 Pt 1` all share `pointNumber === 1`, interleaving the entire match (known bug in `PlayByPlayTimeline.tsx:62`; `FlaggedPointsSummary.tsx:39` is also unsorted). Similarly, sorting `DBGame` by `gameNumber` alone (`PlayByPlayTimeline.tsx:61`) interleaves Game 1 of Set 1 with Game 1 of Set 2.
- **Why `timestamp` alone breaks:** Fast clicks or test/batch writes produce identical ISO millisecond `timestamp` strings, and device clock/NTP/DST/timezone shifts make wall-clock timestamps non-monotonic.
- **Mandatory Sort Contract (matching `matchStore.ts:1460-1469`):**
  1. Sort `DBSet` ascending by `setNumber`.
  2. Map `setId → setNumber`; sort `DBGame` ascending by `(setNumber, gameNumber)`.
  3. Map `gameId → { setNumber, gameNumber }`; drop/quarantine orphan points without a matching `gameId`; sort `DBPoint` ascending by:
     ```ts
     (setNumber, gameNumber, pointNumber) // degenerate fallback only: timestamp, id
     ```

### B. Exact Format & Score-State Replay Rules
Resolve match config with `recoverActiveMatch` legacy defaults (`matchStore.ts:1334-1346`):
- `scoringFormat = match.scoringFormat ?? 'ad'`
- `thirdSetFormat = match.thirdSetFormat ?? 'full-set'`
- `targetGames = match.targetGames ?? parseTargetGames(match.format)` (`matchStore.ts:223-261`: `BEST_OF_*` → `6`, `8-game pro set` → `8`, regex-parsed `4`/`12`/custom → `N`, blank `""` → `6`)
- `setsToWin = getSetsToWin(match.format)` (`matchStore.ts:201-214`: `BEST_OF_1` → `1`, `BEST_OF_3` → `2`, `BEST_OF_5` → `3`, game/pro-only formats → `1`, fallback → `2`)

Before replaying point `pt` (with prior counts `pp, op` in current game, `pg, og` completed games in current set, `ps, os` completed sets in match):
1. **Standard Game (`!isTiebreak && !isMatchTiebreak`):**
   - Point win thresholds (`matchStore.ts:628-660`):
     - `ad`: game won when `(ppAfter >= 4 || opAfter >= 4) && Math.abs(ppAfter - opAfter) >= 2`.
       - Pre-point capability: `playerCanWinGame = pp >= 3 && pp > op`; `opponentCanWinGame = op >= 3 && op > pp`. (`40-40` Deuce: neither can win.)
     - `no-ad`: game won when `(ppAfter >= 4 || opAfter >= 4)` OR `(ppAfter >= 3 && opAfter >= 3 && ppAfter !== opAfter)`.
       - Pre-point capability (`matchStore.ts:321-323`): `decidingPoint = pp === 3 && op === 3`; `playerCanWinGame = decidingPoint || (pp >= 3 && pp > op)`; `opponentCanWinGame = decidingPoint || (op >= 3 && op > pp)`.
       - **Note for `PlayByPlayTimeline` / UI replay:** `Ad-In` = `server` has advantage, `Ad-Out` = `receiver` has advantage (`PlayByPlayTimeline.tsx:92` currently hardcodes `p1Pts > p2Pts` as `"Ad-In"` ignoring server, and misses `no-ad` deciding-point labeling).
   - **Break Point (For Player):** `pt.server === 'OPPONENT' && playerCanWinGame` *(includes `40-40` in `no-ad`!)*.
   - **Break Point Against (Faced by Player):** `pt.server === 'PLAYER' && opponentCanWinGame` *(includes `40-40` in `no-ad`!)*.
   - **Set Point (`PLAYER` / `OPPONENT`):**
     - `playerOnSetPoint = playerCanWinGame && (pg + 1) >= targetGames && (pg + 1) - og >= 2`
     - `opponentOnSetPoint = opponentCanWinGame && (og + 1) >= targetGames && (og + 1) - pg >= 2`
     - *(Works identically for `targetGames = 4, 6, 8, custom` and win-by-2 continuation past `6-6` when user declines tiebreak!)*
   - **Match Point (`PLAYER` / `OPPONENT`):**
     - `playerOnMatchPoint = playerOnSetPoint && (ps + 1) >= setsToWin`
     - `opponentOnMatchPoint = opponentOnSetPoint && (os + 1) >= setsToWin`
2. **Tiebreak & Match Tiebreak (`isTiebreak || isMatchTiebreak`):**
   - `tbTarget = game.tiebreakTargetPoints ?? (isMatchTiebreak ? 10 : 7)` (supports custom `1..99`).
   - Won when `(ppAfter >= tbTarget || opAfter >= tbTarget) && Math.abs(ppAfter - opAfter) >= 2`.
   - Pre-point capability (`matchStore.ts:342-343`): `playerOnTBPoint = pp >= (tbTarget - 1) && pp > op`; `opponentOnTBPoint = op >= (tbTarget - 1) && op > pp`.
   - **Break Points:** Always `false` in tiebreaks (`317`).
   - **Set Tiebreak (`!isMatchTiebreak`):** `playerOnMatchPoint = playerOnTBPoint && (ps + 1) >= setsToWin` (same for Opponent); otherwise `playerOnTBPoint` is a **Set Point**.
   - **Match Tiebreak (`isMatchTiebreak`):** `playerOnTBPoint` / `opponentOnTBPoint` is **Match Point** (and optionally counted as deciding Set Point; `detectPressureContext` returns `'MATCH_POINT'`).

### C. Critical Warning: Do NOT Use `detectPressureContext` Output for Analytics Counts
- `detectPressureContext` (`matchStore.ts:306-356`) collapses pressure into **one mutually-exclusive enum** (`MATCH_POINT > SET_POINT > BREAK_POINT / BREAK_POINT_AGAINST`) and lacks side attribution on `SET_POINT` / `MATCH_POINT`.
- **Example failure if misused:** When Player returns at `5-4, 30-40`, `detectPressureContext` returns `'SET_POINT'`, **hiding** the Break Point opportunity (so Break Points Played/Converted would be undercounted!). When Player serves down `4-5, 30-40`, it returns `'SET_POINT'` (hiding `BREAK_POINT_AGAINST` and hiding which player holds the set point!).
- **Analytics Contract:** Compute **independent, side-attributed booleans** (`isPlayerBreakPoint`, `isPlayerBreakPointFaced`, `isPlayerSetPoint`, `isOpponentSetPoint`, `isPlayerMatchPoint`, `isOpponentMatchPoint`) directly from the replay equations above.

### D. Bonus Ground Truth: `PointClassification` & `shotType` Semantics (`ScoringInterface.tsx:349-369`, `types.ts:119-127`)
- Current `ScoringInterface.tsx:349-354, 1348-1350` ONLY writes 4 `DBPoint.classification` values for **both** sides: `'ACE'`, `'WINNER'`, `'FORCED_ERROR'`, `'UNFORCED_ERROR'`. (`'DOUBLE_FAULT'`, `'OPPONENT_WINNER'`, `'OPPONENT_FORCED_ERROR'` exist in `types.ts` for legacy compatibility.)
- **Attribution rule:**
  - `ACE`, `WINNER`: credited to `pt.winner`. (`OPPONENT_WINNER` → credited to `'OPPONENT'` / `pt.winner`).
  - `UNFORCED_ERROR`, `FORCED_ERROR`: committed by the **point loser** (`pt.winner === 'PLAYER' ? 'OPPONENT' : 'PLAYER'`). (E.g. `winner: 'PLAYER', classification: 'UNFORCED_ERROR'` = Opponent UE; `winner: 'OPPONENT', classification: 'UNFORCED_ERROR'` = Player UE!)
  - `DOUBLE_FAULT` (if present in legacy/future data): committed by `pt.server`.
- `shotType` is **only** populated on `WINNER` / `OPPONENT_WINNER` (`matchStore.ts:535`) and uses the 9 UI values in `ScoringInterface.tsx:359-369` (`FOREHAND`, `BACKHAND`, `FOREHAND_SLICE`, `BACKHAND_SLICE`, `FOREHAND_VOLLEY`, `BACKHAND_VOLLEY`, `OVERHEAD`, `DROP_SHOT`, `LOB`), which is broader than the union in `src/models/types.ts:113`.
