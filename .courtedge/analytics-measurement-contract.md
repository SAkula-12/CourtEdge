# CourtEdge Phase 2 ("My Tennis") — Analytics Measurement Contract

**Status:** Implemented locally and verified; retained as the Phase 2 measurement record
**Owner:** Data & Analytics Engineer (`courtedge-data-analytics`)
**Scope:** Local-first IndexedDB analytics (`/data` and `src/lib/analytics/`) under **ADR-001 (No Computer Vision)** and **ADR-003 (100% Client-Side Offline Persistence)**.
**Source Code Audited:** `src/lib/db.ts`, `src/models/types.ts`, `src/stores/matchStore.ts`, `src/components/gametime/ScoringInterface.tsx`, `src/components/gametime/FinishMatchModal.tsx`, `src/components/gametime/FlaggedPointsSummary.tsx`, `src/components/gametime/NotesLog.tsx`, `.courtedge/audits/05-data-and-analytics.md`.

---

## 0. Core Contract Principles

1. **100% Deterministic & Offline:** Every metric is computed strictly from local Dexie (`CourtEdgeDB`) tables (`matches`, `sets`, `games`, `points`, `notes`). Zero external APIs, zero server calls, zero Computer Vision inputs.
2. **Dual-Denominator Honesty:** Never treat missing, unclassified, or untagged fields as zero-events. Separate total counts ($N_{\text{total}}$), classified counts ($N_{\text{classified}}$), and shot-tagged counts ($N_{\text{shotTagged}}$).
3. **Match Outcome vs. Point Performance Separation:** Forfeits and cancellations decide or end a *match* without inventing points; suspended or in-progress matches contribute *played points/games* without fabricating a match win or loss.
4. **Zero-Denominator & Small-Sample Discipline:** Every ratio returns `null` (rendered as `—`, never `NaN` or `Infinity`) when its denominator is `0`. Proportions with small sample sizes display raw `k/n` counts, 95% Wilson Score Confidence Intervals, and explicit low-sample / partial-log badges.
5. **No Speculative Metrics:** Metrics requiring unpersisted telemetry (1st/2nd serve, serve speed, court placement, error shot types, pause duration, causal claims) are explicitly excluded until capture schemas support them.

---

## 1. Available Persisted Inputs (`CourtEdgeDB` Schema v2)

IndexedDB database `CourtEdgeDB` (`src/lib/db.ts`) contains five flat relational tables.

### 1.1 `db.matches` (`DBMatch`)
**Indexes:** `id, status, synced, date`

| Field | Type | Required | Persisted Behavior & Notes |
| --- | --- | --- | --- |
| `id` | `string` (UUID) | Yes | Primary key. |
| `playerName` | `string` | Yes | Free-text player name at setup (`MatchSetupForm`). Not normalized to a `playerId`. |
| `opponentName` | `string` | Yes | Free-text opponent name at setup. Case/whitespace normalization required for H2H grouping. |
| `date` | `string` (ISO 8601) | Yes | Created via `new Date().toISOString()` in `confirmSetup` (`matchStore.ts:460`). |
| `surface` | `string` | Yes | Typically `'HARD' \| 'CLAY' \| 'GRASS'`, or custom free-text (e.g. `'Indoor carpet'`), or `''` if "Other" left blank. |
| `format` | `'BEST_OF_1' \| 'BEST_OF_3' \| 'BEST_OF_5'` (plus custom strings) | Yes | `MatchSetupForm` can write custom strings (e.g. `'8-game pro set'`) or `''` when "Other" is empty. |
| `status` | `'IN_PROGRESS' \| 'COMPLETED' \| 'ABANDONED' \| 'SUSPENDED'` | Yes | Legacy records may contain `'in-progress'` (case-insensitive check in `recoverActiveMatch`, `matchStore.ts:1326`). |
| `winner` | `'PLAYER' \| 'OPPONENT'` | No | **Critical nuance:** Written by `finishMatch()` (`matchStore.ts:1204`) on `COMPLETED` / `PLAYER_FORFEIT` / `OPPONENT_FORFEIT`, and cleared (`undefined`) on `CANCEL`. **NOT written** when a match ends naturally on match point inside `confirmPoint()` (`matchStore.ts:816` only writes `{ status: 'COMPLETED' }`). |
| `completionReason` | `'COMPLETED' \| 'PLAYER_FORFEIT' \| 'OPPONENT_FORFEIT' \| 'CANCEL'` | No | Written by `finishMatch()`. Omitted on legacy matches and natural match-point completions in `confirmPoint()`. |
| `firstServer` | `'PLAYER' \| 'OPPONENT'` | Yes | Server of Set 1, Game 1. |
| `synced` | `0 \| 1` | Yes | Local sync status flag; non-analytical. |
| `tiebreakProcedure` | `'standard' \| 'coman' \| 'manual'` | No | Optional (v3 setting); defaults to `'standard'` when absent. |
| `thirdSetFormat` | `'full-set' \| '10-point-match-tiebreak'` | No | Optional (v3 setting); defaults to `'full-set'` when absent. |
| `scoringFormat` | `'ad' \| 'no-ad'` | No | Optional (v3 setting); defaults to `'ad'` when absent. |
| `targetGames` | `number` | No | Optional; falls back to `parseTargetGames(format)` (default `6`). |

> **Schema divergence note (`types.ts` vs `db.ts`):** `Match` in `src/models/types.ts` declares `playerId`, `opponentId`, `location`, `indoor`, and `status: 'SCHEDULED'`, none of which are stored on `DBMatch`. Analytics MUST query `DBMatch` fields only.

### 1.2 `db.sets` (`DBSet`)
**Indexes:** `id, matchId, setNumber`

| Field | Type | Required | Persisted Behavior & Notes |
| --- | --- | --- | --- |
| `id` | `string` | Yes | Primary key. |
| `matchId` | `string` | Yes | Foreign key to `DBMatch.id`. |
| `setNumber` | `number` | Yes | 1-indexed (`1, 2, ...`). |
| `playerGames` | `number` | Yes | Updated in `confirmPoint()` at each completed game (`matchStore.ts:731`) and set end (`matchStore.ts:800`). |
| `opponentGames` | `number` | Yes | Updated alongside `playerGames`. May be stale on legacy crash/interrupted writes or forfeits. |
| `tiebreak` | `boolean` | Yes | `true` if set ended in a set tiebreak or was a 10-point match tiebreak (`matchStore.ts:803, 960, 1000`). |
| `winner` | `'PLAYER' \| 'OPPONENT'` | No | Set only when the set concludes naturally (`matchStore.ts:802`). Remains `undefined` on active, suspended, abandoned, or forfeited incomplete sets. |

### 1.3 `db.games` (`DBGame`)
**Indexes:** `id, setId, matchId, gameNumber`

| Field | Type | Required | Persisted Behavior & Notes |
| --- | --- | --- | --- |
| `id` | `string` | Yes | Primary key. |
| `setId` | `string` | Yes | Foreign key to `DBSet.id`. |
| `matchId` | `string` | Yes | Foreign key to `DBMatch.id`. |
| `gameNumber` | `number` | Yes | 1-indexed within `setId`. |
| `server` | `'PLAYER' \| 'OPPONENT'` | Yes | Starting/recorded server of the game (`switchServer()` updates `db.games` at `matchStore.ts:1075`; in tiebreaks, stores `tiebreakFirstServer`). |
| `winner` | `'PLAYER' \| 'OPPONENT'` | No | Set when the game concludes naturally (`matchStore.ts:691`). `undefined` for incomplete games. |
| `isTiebreak` | `boolean` | Yes | `true` for both set tiebreaks and 10-point match tiebreaks. |
| `isMatchTiebreak` | `boolean` | No | `true` on 10-point match tiebreaks created via `resolveMatchTiebreakDecision()`. Absent on older records (fallback: `isTiebreak && set.tiebreak && gameNumber === 1`, matching `matchStore.ts:1445-1446`). |
| `tiebreakTargetPoints` | `number` | No | Target points (e.g. `7` or `10`); falls back to `isMatchTiebreak ? 10 : 7`. |

### 1.4 `db.points` (`DBPoint`)
**Indexes:** `id, gameId, matchId, pointNumber, isCritical`

| Field | Type | Required | Persisted Behavior & Notes |
| --- | --- | --- | --- |
| `id` | `string` | Yes | Primary key. |
| `gameId` | `string` | Yes | Foreign key to `DBGame.id`. |
| `matchId` | `string` | Yes | Foreign key to `DBMatch.id`. |
| `pointNumber` | `number` | Yes | 1-indexed within `gameId` (resets to `1` every game). |
| `server` | `'PLAYER' \| 'OPPONENT'` | Yes | Server at the moment the point was scored (`score.currentServer`). Authoritative at point granularity. |
| `winner` | `'PLAYER' \| 'OPPONENT'` | Yes | Who won the point. |
| `classification` | `string` | Yes | Current UI (`ScoringInterface.tsx:349-354`) emits ONLY: `'ACE'` (restricted to `winner === server`), `'WINNER'`, `'FORCED_ERROR'`, `'UNFORCED_ERROR'`. Legacy/synthetic records may contain `'DOUBLE_FAULT'`, `'OPPONENT_WINNER'`, `'OPPONENT_FORCED_ERROR'`, or unknown/empty values. |
| `shotType` | `string` | No | Current UI (`ScoringInterface.tsx:359-369`) captures `shotType` **only** on `WINNER` (and `OPPONENT_WINNER` in `matchStore.ts:535`): `'FOREHAND'`, `'BACKHAND'`, `'FOREHAND_SLICE'`, `'BACKHAND_SLICE'`, `'FOREHAND_VOLLEY'`, `'BACKHAND_VOLLEY'`, `'OVERHEAD'`, `'DROP_SHOT'`, `'LOB'`. Legacy/model records (`types.ts:113`) may contain `'SERVE'`, `'VOLLEY'`, `'SLICE'`, `'OTHER'`. Always `undefined` on `ACE`, `FORCED_ERROR`, `UNFORCED_ERROR`. |
| `note` | `string` | No | Point-level text/voice note. |
| `flags` | `string` | No | JSON-serialized `CriticalPointFlagType[]` (`'IMPORTANT' \| 'CRITICAL' \| 'WORTH_REVIEWING' \| 'SYSTEM_DETECTED'`). `undefined` when empty. |
| `isCritical` | `0 \| 1` | Yes | **Caveat:** Set to `1` whenever `pendingPointFlags.length > 0` (`matchStore.ts:590`), including `'WORTH_REVIEWING'` or `'IMPORTANT'`. Do **not** treat `isCritical === 1` as synonymous with `'CRITICAL'` flag count. |
| `timestamp` | `string` (ISO 8601) | Yes | Created via `new Date().toISOString()` in `confirmPoint()`. |
| `undo` | `UndoSnapshot` | No | Undo metadata; non-analytical. |

### 1.5 `db.notes` (`DBNote`)
**Indexes:** `id, matchId, scope, scopeRefId`

| Field | Type | Required | Persisted Behavior & Notes |
| --- | --- | --- | --- |
| `id` | `string` | Yes | Primary key. |
| `matchId` | `string` | Yes | Foreign key to `DBMatch.id`. |
| `scope` | `'POINT' \| 'GAME' \| 'MATCH'` | Yes | `saveGameNote()` writes `'GAME'` with `scopeRefId = currentGameId`; `saveMatchNote()` writes `'MATCH'` with `scopeRefId = undefined`. |
| `scopeRefId` | `string` | No | `gameId` or `pointId` depending on `scope`. |
| `text` | `string` | Yes | Trimmed note body. |
| `createdAt` | `string` (ISO 8601) | Yes | Creation timestamp. |

---

## 2. Canonical Match Resolution & Replay Prerequisite

Before computing match-level or point-level KPIs, each match record passes through two deterministic steps:

### 2.1 Match Outcome Resolution (`resolveMatchOutcome`)
Because natural match completion (`matchStore.ts:816`) does not write `DBMatch.winner`, and forfeits do not finalize incomplete `DBSet` rows (`matchStore.ts:1181-1206`), resolve match status and winner in strict priority order:

1. **Normalized Status:** Trim and uppercase `match.status`. Map `'IN-PROGRESS'` → `'IN_PROGRESS'`.
2. **Non-Completed Matches (`status !== 'COMPLETED'`):**
   - `IN_PROGRESS`, `SUSPENDED`, `ABANDONED` (including `completionReason === 'CANCEL'`): `isDecided = false`, `outcome = null`.
3. **Completed Matches (`status === 'COMPLETED'`):**
   - If `completionReason === 'CANCEL'`: treat as `ABANDONED` (`isDecided = false`, `outcome = null`).
   - If `completionReason === 'PLAYER_FORFEIT'`: `isDecided = true`, `outcome = 'LOSS'` (official winner = `'OPPONENT'`), `isForfeit = true`.
   - If `completionReason === 'OPPONENT_FORFEIT'`: `isDecided = true`, `outcome = 'WIN'` (official winner = `'PLAYER'`), `isForfeit = true`.
   - Otherwise (`completionReason === 'COMPLETED'` or `undefined`):
     1. If `match.winner === 'PLAYER'` → `'WIN'`; if `'OPPONENT'` → `'LOSS'`.
     2. Else derive from sets won in `db.sets` (`playerSets = count(s.winner === 'PLAYER')`, `opponentSets = count(s.winner === 'OPPONENT')`, or inferred from completed `DBGame`s if `DBSet.winner` is missing on legacy records):
        - If `playerSets > opponentSets` and (`playerSets >= setsToWin(match.format)` or `playerSets > 0 && opponentSets === 0`? — require `playerSets >= setsToWin` OR if `setsToWin` is unknown/custom, `playerSets > opponentSets` provided at least 1 set has a winner and no active incomplete tie):
        - Wait — rule: For `status === 'COMPLETED'` without `match.winner`:
          - Compute `setsToWin = getSetsToWin(match.format)`.
          - If `playerSets >= setsToWin && playerSets > opponentSets` → `'WIN'`.
          - Else if `opponentSets >= setsToWin && opponentSets > playerSets` → `'LOSS'`.
          - Else if `playerSets !== opponentSets && (playerSets > 0 || opponentSets > 0)` (e.g., retired/legacy completed match where `format` had mismatch) → winner is leader (`'WIN'` if `playerSets > opponentSets`, `'LOSS'` otherwise), tagged `outcomeSource = 'INFERRED_SETS'`.
          - Else → `isDecided = false`, `outcome = null` (corrupted/empty `COMPLETED` match with 0-0 sets and no `winner`).

### 2.2 Canonical Chronological Ordering & Score-State Replay (`replayMatchTimeline`)
For a match `(match, sets, games, points)`:
1. **Orphan & Duplicate Guard:**
   - Index `sets` by `id` (order by `setNumber ASC`, tie-break `id ASC`).
   - Index `games` by `id` belonging to a valid `setId` in `sets` (order by `(setNumber ASC, gameNumber ASC, id ASC)`).
   - Filter `points` belonging to a valid `gameId` in `games` (order by `(setNumber ASC, gameNumber ASC, pointNumber ASC, validTimestamp ASC, id ASC)`).
   - Any point/game/set lacking a valid parent link is counted in `integrity.orphanedRecords` and excluded from replay.
2. **Pre-Point State Reconstruction:**
   Initialize match state with:
   - `scoringFormat = match.scoringFormat ?? 'ad'`
   - `thirdSetFormat = match.thirdSetFormat ?? 'full-set'`
   - `targetGames = match.targetGames ?? parseTargetGames(match.format)`
   - `setsToWin = getSetsToWin(match.format)`
   - Track running `playerSets`, `opponentSets`, `playerGames`, `opponentGames`, and per-game `playerPts`, `opponentPts`.
   - For each game:
     - Determine `isMatchTiebreak = Boolean(game.isMatchTiebreak ?? (game.isTiebreak && set.tiebreak && game.gameNumber === 1))` (matching `matchStore.ts:1445-1446`).
     - Determine `isTiebreak = Boolean(game.isTiebreak || isMatchTiebreak)`.
     - Determine `tbTarget = game.tiebreakTargetPoints ?? (isMatchTiebreak ? 10 : 7)`.
   - Before each point $i$ in the game, snapshot **pre-point state**:
     - `server`: use `point.server` if `'PLAYER' | 'OPPONENT'`; otherwise fall back to tiebreak rotation (`tiebreakServerForPoint(totalPtsInGame, game.server)`) or `game.server`.
     - `isTiebreak`, `isMatchTiebreak`, `isDeuce`, `advantage`, `isNoAdDecidingPoint` (`!isTiebreak && scoringFormat === 'no-ad' && playerPts === 3 && opponentPts === 3`), and pressure flags (Section 3.4).
   - Advance `(playerPts, opponentPts)` by `point.winner` (`'PLAYER' | 'OPPONENT'`), and advance game/set scores when `game.winner` (or reconstructed game completion) occurs.
   - **Important:** Use persisted `DBGame.winner` / `DBSet.winner` to validate boundaries, and never fabricate points that do not exist in `db.points`.

---

## 3. Metric Definitions (Formula, Numerator, Denominator, Edge Cases)

Throughout this contract, let:
- $\text{safeDiv}(a, b) = b > 0 ? a / b : \text{null}$
- $\text{pct}(a, b) = b > 0 ? (a / b) \times 100 : \text{null}$

### 3.1 Overview KPIs (Match-Level vs. Point-Level Strictly Separated)

> **Rule:** Match-level counts (`Matches`, `W-L`, `Win %`) NEVER mix with unfinished matches (`IN_PROGRESS`, `SUSPENDED`, `ABANDONED`/`CANCEL`). Point/Game/Set performance defaults to **all selected matches** (or user-filtered status) and labels non-completed matches clearly.

| Metric | Definition & Formula | Numerator | Denominator | Zero-Denom / Missing-Data Behavior |
| --- | --- | --- | --- | --- |
| **Matches Recorded** | Count of all `DBMatch` rows in scope. | `count(matches)` | — | `0` when empty. |
| **Matches Decided** | Count of matches where `resolveMatchOutcome(m).isDecided === true`. | `count(m where isDecided)` | — | `0`. Includes `PLAYER_FORFEIT` and `OPPONENT_FORFEIT`. |
| **Matches Incomplete / Non-Decided** | Breakdown counts: `inProgressCount`, `suspendedCount`, `abandonedCount`, `undecidedCompletedCount`. | `count` per bucket | — | `0` per bucket. |
| **Match Wins ($W$) / Losses ($L$)** | Among decided matches: $W = \text{count}(\text{outcome} = \text{'WIN'})$, $L = \text{count}(\text{outcome} = \text{'LOSS'})$. | — | — | `0 - 0`. Also track `forfeitWins` / `forfeitLosses` separately as metadata. |
| **Match Win %** | $\text{pct}(W, W + L)$ | $W$ (decided matches won) | $W + L$ (total decided matches) | `null` (`—`) if $W + L = 0$. |
| **Sets W - L & Set Win %** | Across scope matches, count **decided sets** (`DBSet.winner === 'PLAYER'` vs `'OPPONENT'`).<br>$\text{Set Win \%} = \text{pct}(S_W, S_W + S_L)$ | $S_W$ (sets with `winner === 'PLAYER'`) | $S_W + S_L$ (sets with non-null `winner`) | `null` if $S_W + S_L = 0$. **Forfeit rule:** Incomplete sets at forfeit are NOT awarded to forfeit winner in `Sets W-L` (keep `Sets W-L` factual to on-court completed sets). |
| **Games W - L & Game Win %** | Across scope matches, count **decided standard & set-tiebreak games** (`DBGame.winner` present AND `!isMatchTiebreak`).<br>$\text{Game Win \%} = \text{pct}(G_W, G_W + G_L)$ | $G_W$ (non-match-TB games with `winner === 'PLAYER'`) | $G_W + G_L$ | `null` if $G_W + G_L = 0$. Reconciled from `DBGame.winner` rather than `DBSet.playerGames` so in-progress/suspended/legacy sets are always exact. A set tiebreak (`isTiebreak && !isMatchTiebreak`) counts as `1` game (`7-6`); a 10-point match tiebreak (`isMatchTiebreak`) counts as a **Set**, not a standard game. |
| **Points Won / Lost / Total ($N_{\text{total}}$)** | Across scope matches, count valid `DBPoint` rows with `winner in {'PLAYER','OPPONENT'}`. | $P_W = \text{count}(\text{winner} = \text{'PLAYER'})$ | $N_{\text{total}} = P_W + P_L$ | `null` if $N_{\text{total}} = 0$. Forfeits contribute `0` synthetic points. |
| **Total Points Won %** | $\text{pct}(P_W, N_{\text{total}})$ | $P_W$ | $N_{\text{total}}$ | `null` if $N_{\text{total}} = 0$. |
| **Points Dominance Ratio** | $\text{safeDiv}(\text{Return Points Won \%}, 100 - \text{Service Points Won \%})$ — only if both Serve Pts and Return Pts $> 0$ and $(100 - \text{Serve Pts Won \%}) > 0$. | Return Points Won % | Service Points Lost % | `null` if Serve Points Lost $= 0$ or Return Points $= 0$; gate display at $N_{\text{total}} \ge 30$. |

### 3.2 Serve vs. Return KPIs

> **Server attribution rule:** Point-level metrics use `DBPoint.server`. Game-level hold/break metrics use the game's **starting server** (`DBGame.server`, or first point's `server` if `DBGame.server` is invalid) on **non-tiebreak completed games** (`!isTiebreak && !isMatchTiebreak && game.winner !== undefined`). All tiebreaks are excluded from Service/Return Games Held/Broken because serve rotates every 2 points.

| Metric | Formula | Numerator | Denominator | Edge / Missing-Data Rules |
| --- | --- | --- | --- | --- |
| **Service Points Won %** | $\text{pct}(\text{SvcPtsWon}, \text{SvcPtsTotal})$ | `count(p where p.server === 'PLAYER' && p.winner === 'PLAYER')` | `count(p where p.server === 'PLAYER')` | `null` if `SvcPtsTotal === 0`. Includes tiebreak serve points (since `p.server` tracks tiebreak rotation). |
| **Return Points Won %** | $\text{pct}(\text{RetPtsWon}, \text{RetPtsTotal})$ | `count(p where p.server === 'OPPONENT' && p.winner === 'PLAYER')` | `count(p where p.server === 'OPPONENT')` | `null` if `RetPtsTotal === 0`. |
| **Service Games Held %** | $\text{pct}(\text{SvcGamesHeld}, \text{SvcGamesCompleted})$ | `count(g where !isTiebreak && !isMatchTiebreak && g.server === 'PLAYER' && g.winner === 'PLAYER')` | `count(g where !isTiebreak && !isMatchTiebreak && g.server === 'PLAYER' && g.winner != null)` | `null` if `SvcGamesCompleted === 0`. Incomplete games excluded. |
| **Service Games Broken %** | $\text{pct}(\text{SvcGamesBroken}, \text{SvcGamesCompleted})$ | `count(g where !isTiebreak && !isMatchTiebreak && g.server === 'PLAYER' && g.winner === 'OPPONENT')` | `SvcGamesCompleted` | Always $100 - \text{Service Games Held \%}$ when denominator $> 0$; `null` if `0`. |
| **Return Games Broken %** | $\text{pct}(\text{RetGamesBroken}, \text{RetGamesCompleted})$ | `count(g where !isTiebreak && !isMatchTiebreak && g.server === 'OPPONENT' && g.winner === 'PLAYER')` | `count(g where !isTiebreak && !isMatchTiebreak && g.server === 'OPPONENT' && g.winner != null)` | `null` if `RetGamesCompleted === 0`. |
| **Return Games Held Against %** | $\text{pct}(\text{RetGamesHeldAgainst}, \text{RetGamesCompleted})$ | `count(g where !isTiebreak && !isMatchTiebreak && g.server === 'OPPONENT' && g.winner === 'OPPONENT')` | `RetGamesCompleted` | Complement of Return Games Broken %; `null` if `0`. |
| **Player Aces & Ace Rate** | `PlayerAces` count; $\text{Ace Rate} = \text{pct}(\text{PlayerAces}, \text{SvcPtsClassified})$ | `count(p where p.classification === 'ACE' && p.server === 'PLAYER' && p.winner === 'PLAYER')` | Count: none.<br>Rate: `count(p where p.server === 'PLAYER' && isKnownClassification(p))` | **Validity guard:** `ACE` is only valid when `p.winner === p.server` (enforced in UI at `ScoringInterface.tsx:1349`). If a corrupted/legacy record has `classification === 'ACE' && winner !== server`, exclude from `PlayerAces` / `OpponentAces`, record in `integrity.invalidAces`, and treat as `UNCLASSIFIED` for rate denominators. |
| **Opponent Aces & Ace Rate Conceded** | `OpponentAces` count; $\text{pct}(\text{OpponentAces}, \text{RetPtsClassified})$ | `count(p where p.classification === 'ACE' && p.server === 'OPPONENT' && p.winner === 'OPPONENT')` | `count(p where p.server === 'OPPONENT' && isKnownClassification(p))` | Same `winner === server` validity guard. |

### 3.3 Point Classifications & Shot Breakdown

#### Canonical Classification Taxonomy
Known valid `PointClassification` values:
`KNOWN_CLASSIFICATIONS = {'ACE', 'WINNER', 'FORCED_ERROR', 'UNFORCED_ERROR', 'DOUBLE_FAULT', 'OPPONENT_WINNER', 'OPPONENT_FORCED_ERROR'}`

Define:
- $N_{\text{total}} = \text{count(valid points)}$
- $N_{\text{classified}} = \text{count}(p \text{ where } p.\text{classification} \in \text{KNOWN\_CLASSIFICATIONS} \text{ and passes Ace/DF server validity})$
- $\text{Classification Coverage \%} = \text{pct}(N_{\text{classified}}, N_{\text{total}})$

#### Polarity Mapping (Authoritative on `DBPoint.winner` + `DBPoint.classification`)

Because `ScoringInterface.tsx` emits identical `'WINNER'`, `'FORCED_ERROR'`, and `'UNFORCED_ERROR'` strings regardless of which side won the point, polarity MUST be resolved by combining `classification` with `winner`:

| Metric | Exact Condition | Numerator | Denominator (Rate) | Notes |
| --- | --- | --- | --- | --- |
| **Player Winners** | `p.winner === 'PLAYER' && p.classification === 'WINNER'` | Count matching | $N_{\text{classified}}$ (or `P_W` when showing share of points won — label explicitly!) | Primary display: **count + % of classified points** ($N_{\text{classified}}$). |
| **Opponent Winners** | `p.winner === 'OPPONENT' && (p.classification === 'WINNER' \|\| p.classification === 'OPPONENT_WINNER')` | Count matching | $N_{\text{classified}}$ | Includes legacy/synthetic `OPPONENT_WINNER`. If corrupted record has `OPPONENT_WINNER && winner === 'PLAYER'`, reclassify as `UNKNOWN` (`integrity.anomalies`). |
| **Player Unforced Errors (UE)** | `p.winner === 'OPPONENT' && p.classification === 'UNFORCED_ERROR'` | Count matching | $N_{\text{classified}}$ | Player erred, giving opponent the point. |
| **Opponent Unforced Errors** | `p.winner === 'PLAYER' && p.classification === 'UNFORCED_ERROR'` | Count matching | $N_{\text{classified}}$ | Opponent erred, giving player the point. |
| **Forced Errors Drawn (by Player)** | `p.winner === 'PLAYER' && (p.classification === 'FORCED_ERROR' \|\| p.classification === 'OPPONENT_FORCED_ERROR')` | Count matching | $N_{\text{classified}}$ | Player's shot forced an opponent error (`winner === 'PLAYER'`). |
| **Forced Errors Conceded (by Player)** | `p.winner === 'OPPONENT' && p.classification === 'FORCED_ERROR'` | Count matching | $N_{\text{classified}}$ | Opponent's shot forced a player error (`winner === 'OPPONENT'`). (If corrupted/synthetic `OPPONENT_FORCED_ERROR && winner === 'OPPONENT'`, treat as `Forced Errors Conceded` so `winner` is never contradicted.) |
| **Player Double Faults (Defensive)** | `p.classification === 'DOUBLE_FAULT' && p.server === 'PLAYER' && p.winner === 'OPPONENT'` | Count matching | `SvcPtsClassified` | **Not emitted by current UI.** Treated defensively for legacy/synthetic rows. If `DOUBLE_FAULT` has `winner === server`, mark `UNKNOWN` in `integrity.anomalies`. Only render Double Fault UI row/badge if `playerDoubleFaults + opponentDoubleFaults > 0` (with note that current live capture does not distinguish DFs from Unforced Errors). |
| **Opponent Double Faults (Defensive)** | `p.classification === 'DOUBLE_FAULT' && p.server === 'OPPONENT' && p.winner === 'PLAYER'` | Count matching | `RetPtsClassified` | Same defensive rule. |
| **Winner-to-UE Ratio** | $\text{safeDiv}(\text{PlayerWinners} + \text{PlayerAces}, \text{PlayerUE})$ | $\text{PlayerWinners} + \text{PlayerAces}$ | $\text{PlayerUE}$ | `null` (`—`) if $\text{PlayerUE} = 0$ (show raw counts e.g. `12W / 0UE`). Also provide **Net Aggression Margin** $= (\text{PlayerWinners} + \text{PlayerAces} + \text{ForcedErrorsDrawn}) - \text{PlayerUE}$. |
| **Unclassified / Unknown Points** | `p.classification` missing, empty, unrecognized, or failed Ace/DF validity | Count matching | $N_{\text{total}}$ | Surfaced whenever $> 0$; if classification coverage $< 60\%$ in a match, mark tactical breakdown `"Partial log"`. |

#### Shot-Type Breakdown (Winners Only)
- Applies strictly to **Player Winners** (`winner === 'PLAYER' && classification === 'WINNER'`) and optionally **Opponent Winners** (`winner === 'OPPONENT' && (classification === 'WINNER' || classification === 'OPPONENT_WINNER')`).
- **Supported `shotType` values:**
  - UI `SHOT_TYPES`: `'FOREHAND'`, `'BACKHAND'`, `'FOREHAND_SLICE'`, `'BACKHAND_SLICE'`, `'FOREHAND_VOLLEY'`, `'BACKHAND_VOLLEY'`, `'OVERHEAD'`, `'DROP_SHOT'`, `'LOB'`.
  - Legacy `types.ts` values: `'SERVE'`, `'VOLLEY'`, `'SLICE'`, `'OTHER'`.
  - Any other non-empty string → bucket under `'OTHER'` (preserving raw label in debug/detail); `undefined` / `''` → `'UNTAGGED'`.
- **Dual Denominator for Shot Share:**
  - $N_{\text{winners,tagged}} = \text{count(Player Winners where } \text{shotType} \text{ is non-empty)}$
  - Shot share % $= \text{pct}(\text{Winners}_{\text{shotType}}, N_{\text{winners,tagged}})$
  - Show coverage note if $N_{\text{winners,tagged}} < \text{PlayerWinners}$ (e.g., `"Based on 9/12 tagged winners"`).
- **Explicit Prohibition:** NEVER compute shot-type breakdown on `UNFORCED_ERROR` or `FORCED_ERROR`, as `shotType` is not captured for errors in `ScoringInterface.tsx`.

### 3.4 Score-State Replay & Pressure Opportunities

All pressure metrics are derived by `replayMatchTimeline()` from **pre-point score state**.

#### Pre-Point State Definitions
In a standard (non-tiebreak) game with pre-point points `(pp, op)`, `scoringFormat` (`'ad' | 'no-ad'`), `targetGames`, `setsToWin`:
- `isNoAdDecidingPoint = (scoringFormat === 'no-ad' && pp === 3 && op === 3)`
- `playerCanWinGame = isNoAdDecidingPoint || (pp >= 3 && pp > op)`
- `opponentCanWinGame = isNoAdDecidingPoint || (op >= 3 && op > pp)`
- `playerCanWinSet = playerCanWinGame && (playerGames + 1 >= targetGames) && (playerGames + 1 - opponentGames >= 2)`
- `opponentCanWinSet = opponentCanWinGame && (opponentGames + 1 >= targetGames) && (opponentGames + 1 - playerGames >= 2)`
- `playerCanWinMatch = playerCanWinSet && (playerSets + 1 >= setsToWin)`
- `opponentCanWinMatch = opponentCanWinSet && (opponentSets + 1 >= setsToWin)`

In a tiebreak (`isTiebreak || isMatchTiebreak`) with `tbTarget = game.tiebreakTargetPoints ?? (isMatchTiebreak ? 10 : 7)`:
- `playerCanWinTB = pp >= (tbTarget - 1) && pp > op`
- `opponentCanWinTB = op >= (tbTarget - 1) && op > pp`
- `playerCanWinSet = !isMatchTiebreak && playerCanWinTB`
- `opponentCanWinSet = !isMatchTiebreak && opponentCanWinTB`
- `playerCanWinMatch = (isMatchTiebreak && playerCanWinTB) || (!isMatchTiebreak && playerCanWinTB && (playerSets + 1 >= setsToWin))`
- `opponentCanWinMatch = (isMatchTiebreak && opponentCanWinTB) || (!isMatchTiebreak && opponentCanWinTB && (opponentSets + 1 >= setsToWin))`

> **Note:** On a single point, tags are **non-mutually-exclusive** boolean flags on the point state (e.g., a point at `40-30` on opponent's serve at `5-4` is simultaneously a **Break Point**, **Set Point**, and possibly **Match Point**). Count each opportunity in its respective KPI! (Meanwhile, for single-tag UI display priority or leverage weighting, use `Match Point > Set Point > Break Point`).

| Metric | Exact Pre-Point Condition | Numerator | Denominator | Edge / Incomplete-Match Behavior |
| --- | --- | --- | --- | --- |
| **Break Points Created (Opportunities)** | `!isTiebreak && !isMatchTiebreak && server === 'OPPONENT' && playerCanWinGame` | `count(points matching)` | — | Point-level count (standard tennis box-score definition: e.g. `15-40` lost then `30-40` won = `2` BP opportunities). |
| **Break Points Converted & %** | Same as BP Created; converted when `point.winner === 'PLAYER'` | `count(BP Created points where winner === 'PLAYER')` | `BreakPointsCreated` | `null` if `BreakPointsCreated === 0`. *(Note: in `ad` scoring a game can have multiple BPs; winning the point on BP in `ad` only converts the game if `pp` was already ahead, i.e., `playerCanWinGame` in standard tennis guarantees winning that point wins the game! Even at `40-40` no-ad, winning that point wins the game. Thus `winner === 'PLAYER'` on a BP point ALWAYS equals converting the break!)* |
| **Break Points Faced** | `!isTiebreak && !isMatchTiebreak && server === 'PLAYER' && opponentCanWinGame` | `count(points matching)` | — | Point-level count. |
| **Break Points Saved & %** | Same as BP Faced; saved when `point.winner === 'PLAYER'` | `count(BP Faced points where winner === 'PLAYER')` | `BreakPointsFaced` | `null` if `BreakPointsFaced === 0`. Note: if player saves a BP at `30-40` (goes to `40-40`), that counts as `1/1` BP saved; if opponent then wins `Ad-Out` and breaks, total becomes `1/2` BP saved (50%) — standard ATP/WTA accounting. Also optionally compute **Game-Level Break-Point Hold %** (`held games / games where ≥1 BP faced`). |
| **Set Points For / Converted %** | `playerCanWinSet` | `count(points where playerCanWinSet && winner === 'PLAYER')` | `count(points where playerCanWinSet)` | `null` if denominator `0`. |
| **Set Points Against / Saved %** | `opponentCanWinSet` | `count(points where opponentCanWinSet && winner === 'PLAYER')` | `count(points where opponentCanWinSet)` | `null` if denominator `0`. |
| **Match Points For / Converted %** | `playerCanWinMatch` | `count(points where playerCanWinMatch && winner === 'PLAYER')` | `count(points where playerCanWinMatch)` | `null` if denominator `0`. |
| **Match Points Against / Saved %** | `opponentCanWinMatch` | `count(points where opponentCanWinMatch && winner === 'PLAYER')` | `count(points where opponentCanWinMatch)` | `null` if denominator `0`. |
| **No-Ad Deciding Points Won %** | `isNoAdDecidingPoint` (`!isTiebreak && scoringFormat === 'no-ad' && pp === 3 && op === 3`) | `count(points matching where winner === 'PLAYER')` | `count(points matching)` | `null` if `0`. Retroactively fixes `detectPressureContext` bug in `matchStore.ts:321`. |
| **Tiebreak Points Won %** | `game.isTiebreak || game.isMatchTiebreak` | `count(TB points where winner === 'PLAYER')` | `count(TB points)` | `null` if `0`. Can split Set Tiebreaks vs Match Tiebreaks. |
| **Tiebreak Sets / Tiebreaks W - L** | Completed tiebreak games (`(game.isTiebreak \|\| game.isMatchTiebreak) && game.winner != null`) | `count(TB games where winner === 'PLAYER')` | `count(completed TB games)` | `null` if `0`. Incomplete tiebreaks excluded from W-L, included in TB Points Won %. |
| **Scoring Streaks & Momentum** | Computed within each match timeline (never concatenated across separate matches):<br>- **Max Point Win Streak:** max consecutive `winner === 'PLAYER'` points in a match.<br>- **Max Point Loss Streak:** max consecutive `winner === 'OPPONENT'` points in a match.<br>- **Max Game Win / Loss Streak:** max consecutive non-match-TB `DBGame.winner === 'PLAYER'` / `'OPPONENT'` in a match.<br>- **Lead Conversion %:** completed non-TB games won after reaching `40-0`, `40-15`, or `30-0` (if serving) / `0-40`, `15-40`, or `0-30` (if returning).<br>- **Comeback Hold %:** completed non-TB service games held after trailing `0-30`, `0-40`, or `15-40`.<br>- **Post-Break Consolidation %:** next service game held immediately following a break of opponent's serve (within the same set).<br>- **Immediate Break-back %:** a player service game lost, followed by the immediately consecutive opposing-service game won by the player in the same set. Records with a missing/intervening game are excluded.<br>- **Bounce-back after Player UE %:** player-won points immediately following a contiguous, logged `UNFORCED_ERROR` point won by the opponent. A missing next point does not become a failure. | Matching points or games | Eligible recorded successor events | Streaks default to `0` if 0 points/games; response rates return `null` when no eligible successor exists. |
| **Pressure vs. Neutral Win %** | High-Leverage ($H$): points where `playerCanWinGame && server === 'OPPONENT'` OR `opponentCanWinGame && server === 'PLAYER'` OR `playerCanWinSet` OR `opponentCanWinSet` OR `playerCanWinMatch` OR `opponentCanWinMatch` OR `isDeuce` OR (`pp === 2 && op === 2` i.e. `30-30`) OR (`isTiebreak && pp >= 4 && op >= 4`).<br>Neutral ($L$): all other points. | `count(points in H/L where winner === 'PLAYER')` | `count(points in H/L)` | `null` if `0`. Gate comparative "Clutch Delta" ($\text{Win\%}_H - \text{Win\%}_L$) at $|H| \ge 10$ AND $|L| \ge 10$. |

### 3.5 Match Trends, Splits & Statistical Safeguards

#### Filter & Split Dimensions
1. **Date Range:** Filter `DBMatch.date` (parsed to epoch ms; invalid dates placed in `"Undated"` bucket or excluded from date-bounded queries). Presets: Last 7d, Last 30d, Last 90d, Season/Year, All Time, Custom.
2. **Surface:** Normalize via `trim().toUpperCase()` for presets (`HARD`, `CLAY`, `GRASS`), preserving cleaned title-case for custom strings (e.g., `INDOOR CARPET`), and `'UNSPECIFIED'` when empty.
3. **Format:** Group by canonical format (`BEST_OF_1`, `BEST_OF_3`, `BEST_OF_5`, or custom format string / `'UNSPECIFIED'`).
4. **Match Status Filter:** Default overview/trends to `COMPLETED` decided matches for Match W-L, and `All Recorded` (with optional `Completed Only` toggle) for Point/Shot stats.
5. **Recent $N$ vs. Prior $N$ Rolling Split:**
   - Sort matches chronologically by `(date DESC, id DESC)`.
   - **Recent Window:** Most recent $N_{\text{matches}}$ (default $N = 3\text{–}5$, configurable) matches that have $\ge 1$ logged point.
   - **Prior Window:** Preceding $N_{\text{matches}}$ (or all prior matches if fewer than $2N$ total, provided prior window has $\ge 2$ matches and $\ge n_{\min}$ points).

#### Mandatory Sample-Size Thresholds ($n_{\min}$) & Uncertainty Warnings

| Scope | Minimum Threshold ($n_{\min}$) | Behavior Below $n_{\min}$ | Uncertainty Indicator |
| --- | --- | --- | --- |
| **Single-Match Point KPIs** (Serve%, Return%, UE%, Winner%) | $n \ge 15$ points in denominator | Render raw `k/n` + `"Low sample"` badge; suppress interpretive callouts. | 95% Wilson CI computed on all proportions. |
| **Single-Match Game / Pressure KPIs** (Hold%, Break%, BP Saved/Converted, No-Ad) | $\ge 3$ completed games OR $\ge 4$ pressure opportunities | Render raw `k/n` (e.g. `1/2 BP saved`) + `"Low sample"` badge; omit percentage-based verdict. | 95% Wilson CI width shown on hover/detail. |
| **High-Leverage Clutch Delta ($\Delta_{\text{clutch}}$)** | $|H| \ge 10$ AND $|L| \ge 10$ points | Suppress delta comparison; show raw $H$ and $L$ counts only. | 95% Wilson CI for both $H$ and $L$. |
| **Multi-Match Splits** (Surface, Format, Opponent H2H) | $n \ge 30$ points AND $\ge 2$ matches per split bucket | Show counts/rates muted with `"Needs ≥2 matches & 30 pts"` pill; block "Best/Worst surface" callout. | 95% Wilson CI per bucket. |
| **Recent $N$ vs. Prior $N$ Trend Callout** | $n_{\text{recent}} \ge 40$ pts ($\ge 2$ matches) AND $n_{\text{prior}} \ge 40$ pts ($\ge 2$ matches) | Show side-by-side numbers without directional trend badge. | **Callout Gate:** Surface directional trend badge ONLY if two-proportion $|z| \ge 1.645$ ($p < 0.10$) **AND** $|\Delta| \ge 6.0\text{ percentage points}$. |
| **Classification Coverage Gate** | $\text{Coverage \%} = N_{\text{classified}} / N_{\text{total}} \ge 60\%$ (warn $< 85\%$) | $< 85\%$: show `"Based on k/N classified points"` transparency note.<br>$< 60\%$: label tactical breakdown `"Partial log"` and exclude match from career Winner/UE rate callouts (still include in basic Points Won/Lost if points exist). | Always display $N_{\text{classified}} / N_{\text{total}}$. |

#### 95% Wilson Score Confidence Interval Formula
For any proportion $\hat{p} = k / n$ with $n > 0$ and $z = 1.96$:
$$\text{CI}_{95} = \left[ \max\left(0, \frac{\hat{p} + \frac{z^2}{2n} - z\sqrt{\frac{\hat{p}(1-\hat{p})}{n} + \frac{z^2}{4n^2}}}{1 + \frac{z^2}{n}}\right),\ \min\left(1, \frac{\hat{p} + \frac{z^2}{2n} + z\sqrt{\frac{\hat{p}(1-\hat{p})}{n} + \frac{z^2}{4n^2}}}{1 + \frac{z^2}{n}}\right) \right]$$
Return `null` when $n = 0$.

### 3.6 Qualitative Data (Flags & Notes — Strictly Factual)

1. **Flag Parsing (`DBPoint.flags`):**
   - Safely `JSON.parse(point.flags)` inside `try/catch`; verify `Array.isArray(parsed)`.
   - Count each flag type **independently** (a point can carry multiple flags):
     - `criticalCount`: points containing `'CRITICAL'`
     - `importantCount`: points containing `'IMPORTANT'`
     - `reviewCount`: points containing `'WORTH_REVIEWING'`
     - `systemDetectedCount`: points containing `'SYSTEM_DETECTED'`
   - **Bug correction vs legacy `FlaggedPointsSummary.tsx`:** Do NOT merge `SYSTEM_DETECTED` into `CRITICAL`, and do NOT use `DBPoint.isCritical === 1` as the count for `CRITICAL` (since `matchStore.ts:590` sets `isCritical = 1` for *any* flag).
   - **Flagged-Point Outcomes:** For each flag category, report `won / total` (and % only when `total >= 4`) — strictly factual.
2. **Notes Aggregation (`DBPoint.note` + `DBNote`):**
   - Point notes: `point.note?.trim()` non-empty, plus any `db.notes` with `scope === 'POINT'`.
   - Game notes: `db.notes` with `scope === 'GAME'` (linked via `scopeRefId === game.id`, resolving set & game number).
   - Match notes: `db.notes` with `scope === 'MATCH'`.
   - Sort notes chronologically using match timeline order `(setNumber, gameNumber, pointNumber)` for point/game notes, and `createdAt` for match notes.
   - Surface factual counts (`totalNotes`, `pointNotesCount`, `gameNotesCount`, `matchNotesCount`), exact `QUICK_TAGS` frequency counts (e.g., `#ForehandMiss: 4`), and verbatim excerpts with score context (`Set 2, G4, 30-40`).
   - **Strictly Prohibited:** No fake sentiment labels ("positive/negative/frustrated"), no inferred mental-state scores, no LLM-hallucinated summaries.

---

## 4. Edge-Case & Historical Compatibility Rules

| Edge Case | Exact Rule |
| --- | --- |
| **`COMPLETED` + `COMPLETED` (or `undefined` `completionReason`)** | Included in Match W-L (using `DBMatch.winner`, or `DBSet` winners if `DBMatch.winner` is `undefined` as occurs on natural match-point ends in `matchStore.ts:816`), Sets W-L, Games W-L, and all Point/Serve/Return/Pressure stats. |
| **`COMPLETED` + `PLAYER_FORFEIT` / `OPPONENT_FORFEIT`** | Included in Match W-L (`DBMatch.winner` authoritative; fallback `OPPONENT` for `PLAYER_FORFEIT`, `PLAYER` for `OPPONENT_FORFEIT`). Incomplete sets/games at the time of forfeit are **excluded** from `Sets W-L` and `Games W-L`. Points played prior to forfeit ARE included in point/serve/return/pressure stats (tagged `"Forfeit"`). |
| **`ABANDONED` (`CANCEL` or legacy)** | **Excluded** from Match W-L (`isDecided = false`). Any completed sets/games and logged points before abandonment ARE included in Point/Game/Set performance views when `"Include incomplete matches"` is active (default: excluded from Match W-L; toggleable for Point stats, default **excluded** from trend comparisons unless user selects "All matches" or match has $\ge 15$ points — specify clearly: default Career/Trends to `COMPLETED` + `IN_PROGRESS`/`SUSPENDED`? **Contract decision:** Default Match Record (`W-L`) = `Decided COMPLETED` only; Default Point/Shot Analytics = `COMPLETED` (non-cancelled) + `SUSPENDED` + `IN_PROGRESS` matches that have $\ge 1$ point, with a prominent status filter pill `[Completed Only | Include In-Progress & Suspended | Include Abandoned]` so zero played points are silently lost while incomplete matches never corrupt W-L). |
| **`SUSPENDED` & `IN_PROGRESS` (incl. `'in-progress'`)** | **Excluded** from Match W-L. Included in live/current-session and "All Logged Points" performance analytics; clearly badged `"In Progress"` or `"Suspended"`. |
| **Legacy `DBMatch` missing `winner` / `completionReason`** | Resolve winner via `DBSet.winner` counts (or `DBGame.winner` counts if `DBSet.winner` is missing); if tied or `0-0`, mark `undecidedCompleted` and exclude from Match W-L. |
| **Legacy `DBMatch` missing `scoringFormat` / `thirdSetFormat` / `targetGames` / `tiebreakProcedure`** | Default `scoringFormat = 'ad'`, `thirdSetFormat = 'full-set'`, `tiebreakProcedure = 'standard'`, `targetGames = parseTargetGames(match.format)` (which defaults to `6`). |
| **Stale/incomplete `DBSet` game counts vs `DBGame` winners** | Derive `playerGames` and `opponentGames` per set from `DBGame` rows with `winner` present whenever `games.length > 0`; fall back to `DBSet.playerGames` / `DBSet.opponentGames` only if a legacy set has `0` `DBGame` rows. |
| **Tiebreaks (`isTiebreak`, `isMatchTiebreak`, `tiebreakTargetPoints`)** | Detect `isMatchTiebreak = Boolean(g.isMatchTiebreak ?? (g.isTiebreak && set.tiebreak && g.gameNumber === 1))`. Exclude ALL tiebreaks from Service/Return Games Held/Broken. Include set tiebreaks (`!isMatchTiebreak`) as `1` game in `Games W-L`; exclude 10-point match tiebreaks from `Games W-L` (count as `1` set in `Sets W-L` and in `Tiebreaks W-L`). Target defaults: `10` for match tiebreak, `7` otherwise. |
| **Duplicate / out-of-order `pointNumber` or `gameNumber` or `setNumber`** | Sort deterministically using `(setNumber ASC, gameNumber ASC, pointNumber ASC, parsedTimestamp ASC, id ASC)`. Never crash on duplicate indices; replay processes every valid point in sorted order. |
| **Missing / unparseable `timestamp` or `createdAt`** | Validate via `Number.isFinite(Date.parse(ts))`. Invalid timestamps sort last within tie-breakers and are excluded from inter-point / match-span elapsed-time metrics (never emit `NaN`). |
| **Negative / non-finite / malformed numeric fields** | Clamp/sanitize `playerGames`, `opponentGames`, `setNumber`, `gameNumber`, `pointNumber`: ignore or sanitize non-finite/negative values during aggregation and increment `integrity.anomalies`. |
| **Unknown `classification` / `shotType` / malformed `flags` JSON** | Unknown `classification` → counted in $N_{\text{total}}$, excluded from $N_{\text{classified}}$; unknown `shotType` → bucketed as `'OTHER'`; invalid `flags` JSON → treated as `[]` without throwing. |
| **Zero matches / Empty DB** | Return valid empty-state view model (`matchesRecorded: 0`, all rates `null`, empty arrays, `hasData: false`) without errors. |

---

## 5. Unsupported Metrics (Explicitly Excluded from Phase 2)

The following metrics **MUST NOT** be computed, estimated, or surfaced in Phase 2 (`/data`) because the required data is not captured in `CourtEdgeDB` (and Computer Vision is locked under ADR-001):

1. **Serve Speed / Velocity / Spin / Ball Trajectory** (requires hardware/CV — prohibited by ADR-001).
2. **Shot Placement / Depth / Court Zone / Crosscourt vs. Down-the-Line** (no spatial coordinates or zone fields on `DBPoint`).
3. **1st Serve %, 1st Serve Won %, 2nd Serve Won %, 1st/2nd Return Won %** (`DBPoint` has no `serveNumber` or fault indicator).
4. **Shot-Type Breakdown on Errors** (e.g., "Backhand Unforced Error Rate" — `ScoringInterface.tsx` skips `SHOT_DETAIL` for `UNFORCED_ERROR` and `FORCED_ERROR`).
5. **Rally Length / Shot Count per Point** (no rally-length bucket persisted on `DBPoint`).
6. **True Active Match Duration & Rain/Pause Duration** (`SUSPENDED` pause intervals and setup-to-first-point gaps are not logged; at most, raw `firstPoint.timestamp` to `lastPoint.timestamp` may be shown *only* with an explicit `"Span from first to last logged point (includes pauses)"` disclaimer if displayed at all).
7. **Indoor/Outdoor, Weather, Venue, Opponent Handedness/UTR Splits** (not persisted on `DBMatch`).
8. **Causal Explanations & Uncalibrated Win Probability** (e.g., *"You lost because of fatigue"* or fake `"Win Probability: 62%"` — strictly prohibited; surface descriptive correlations and sample-gated deltas only).
9. **Note Sentiment / Emotion Scores** (no NLP sentiment scoring on `DBNote` / `DBPoint.note`).

---

## 6. IndexedDB Query & Performance Contract

All analytics reads (`src/lib/analytics/`) MUST:
1. Query `db.matches` using indexed `date` / `status` where filtered, and batch-load child rows for the selected `matchId` set via `.where('matchId').anyOf(matchIds)` on `db.sets`, `db.games`, `db.points`, `db.notes` (avoiding $N+1$ per-match queries and avoiding loading `DBPoint.undo` payloads into view-model memory after read).
2. Expose pure TypeScript calculator functions accepting `(matches, sets, games, points, notes)` with zero Dexie coupling inside calculation logic so `courtedge-qa` can unit-test every formula and edge case in Node (`tests/`) without IndexedDB mocks.

## Phase 2 measurement decisions after recovery

The transmitted Product Requirements and draft measurement contract differed on the prior trend window. The implementation uses the three latest eligible logged matches by default against all earlier eligible matches, consistent with section 3.5 of the Founder-approved product scope. The comparison is descriptive. The two-proportion flag is conservative and repeated points within a match are not independent observations.

Career games count recorded completed game winners and exclude a match tiebreak. A recorded set score may still be displayed when older game rows are absent. Rates with zero observations have no percentage. The outcome and point-rate denominators remain separate. Only recorded winner shot types are categorized. Forfeits count as official outcomes when recorded and contribute only the points actually logged. Unsupported measurements such as serve speed, placement, first-serve statistics, unrecorded double faults and causal coaching remain unavailable.
