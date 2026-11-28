# Recovered Antigravity report

- Baseline checkout: `5071aa5`
- Parent conversation: `3ee7812e-0818-426c-a40f-4f2b121846fa`
- Specialist conversation: `13241385-83fa-40c4-ac68-5319f569061f`
- Saved message: `01350057-c641-4bf9-9f7f-2064451dc61c.json`
- Saved timestamp: `2026-11-27T22:00:56.019075200Z`

Historical specialist output. Assertions, citations, and proposals retain their original status. See the [archive index](README.md) for corroboration and outstanding work.

---

# CourtEdge Data, Analytics & Non-CV AI Evaluation (Read-Only)

**Scope Reviewed:** `src/lib/db.ts`, `src/models/types.ts`, `src/stores/matchStore.ts`, `src/stores/profileStore.ts`, `src/app/dashboard/match/[matchId]/page.tsx`, `src/app/data/page.tsx`, `src/app/learn/page.tsx`, plus supporting capture/display modules (`ScoringInterface.tsx`, `MatchSetupForm.tsx`, `PlayByPlayTimeline.tsx`, `FlaggedPointsSummary.tsx`, `PressurePrompt.tsx`, `NotesLog.tsx`, `ConflictResolutionUI.tsx`, `useSpeechToText.ts`) against **Tennis App PRD v2.0** (Sections 4.1, 4.2, 20–28, 59) under **ADR-001 (No Computer Vision)**.

---

## 1. Current Data Model vs. Analytics Ambitions

### 1.1 What CAN Be Accurately Computed Today
From `DBMatch`, `DBSet`, `DBGame`, `DBPoint`, and `DBNote` (`src/lib/db.ts:5-64`), client-side calculators can reliably compute:
1. **Basic Match/Set/Game Outcomes (with caveats):**
   - Total points won/lost, service points won vs. return points won (`DBPoint.server` vs. `DBPoint.winner` at `src/lib/db.ts:46-47`).
   - Service games held vs. broken (`DBGame.server` vs. `DBGame.winner` at `src/lib/db.ts:36-37`, noting `switchServer` at `matchStore.ts:1021-1026` mutates memory without updating `DBGame.server`, so `DBPoint.server` is more reliable).
   - Set-level game totals once completed (`DBSet.playerGames`, `DBSet.opponentGames`, `DBSet.winner` at `db.ts:25-28`). *For in-progress/suspended matches, `DBSet` is not updated per game (`matchStore.ts:681` only updates `DBGame`, while `DBSet` is only updated at set completion at `matchStore.ts:792-797`), so games must be derived from `DBGame.winner`.*
2. **Coarse Point-Outcome Totals:**
   - **Aces** (for server, filtered by `pendingPointWinner === score.currentServer` in `ScoringInterface.tsx:1460`).
   - **Winners & Winner Shot Breakdown** (`classification === 'WINNER'` + `DBPoint.shotType` at `db.ts:48-49`).
   - **Unforced Errors & Forced Errors — ONLY if polarity is interpreted via `winner`:** Because `CLASSIFICATIONS` in `ScoringInterface.tsx:281-286` sends `FORCED_ERROR` / `UNFORCED_ERROR` for *both* winners, `(winner === 'OPPONENT' && classification === 'UNFORCED_ERROR')` represents a **Player UE**, whereas `(winner === 'PLAYER' && classification === 'UNFORCED_ERROR')` represents an **Opponent UE**.
3. **Reconstructed Score-State & Pressure Metrics (via Replay):**
   - By replaying `DBPoint`s per `DBGame` using `DBMatch.scoringFormat`, `DBMatch.thirdSetFormat`, and `parseTargetGames(DBMatch.format)`, we can reconstruct the exact point score (`0-0`, `15-30`, `40-40`, `Ad-In/Out`, tiebreak score) prior to every point.
   - This enables **Break Points Faced/Saved**, **Break Points Created/Converted**, **Set/Match Points**, **Game-Point Conversion**, and **No-Ad Deciding Points** without needing new DB columns for past matches.
4. **Approximate Pacing & Timestamp Analytics:**
   - `DBPoint.timestamp` (`db.ts:53`, `matchStore.ts:580`) supports inter-point time intervals, game/set pace, and active match duration (`lastPoint - firstPoint`), though rain delays (`SUSPENDED`) or setup-to-first-point gaps are untracked.
5. **Flagged Moments & Qualitative Notes:**
   - Flagged-point win rates (`DBPoint.flags`, `DBPoint.isCritical` at `db.ts:51-52`) and text/voice notes across `DBPoint.note` (`db.ts:50`) and `DBNote` (`db.ts:57-64`, `scope: 'POINT' | 'GAME' | 'MATCH'`).

---

### 1.2 Crucial Tennis KPIs & PRD Requirements That CANNOT Be Computed Today

| Missing KPI / PRD Requirement | PRD Ref | Exact Codebase Gap |
| --- | --- | --- |
| **Double Faults & Double-Fault Trends** | §20, §23 | `PointClassification.DOUBLE_FAULT` exists in `src/models/types.ts:124`, but is **omitted** from `CLASSIFICATIONS` in `ScoringInterface.tsx:281-286`. Never recorded structurally. |
| **1st Serve %, 1st Serve Won %, 2nd Serve Won %, 1st/2nd Return Won %** | §23 ("serve performance") | `DBPoint` (`db.ts:41-54`) has no `serveNumber` (`1 \| 2`) or `firstServeIn` field; `ScoringInterface.tsx` has no serve-fault capture. |
| **Shot-Specific Error Rates (e.g., "Backhand Unforced Error Rate")** | §4.4, §23 | `selectClassification` (`matchStore.ts:501-507`) only routes to `SHOT_DETAIL` (`shotType` selection) for `WINNER` / `OPPONENT_WINNER`. `UNFORCED_ERROR` and `FORCED_ERROR` always have `shotType === undefined`. Also `SHOT_TYPES` (`ScoringInterface.tsx:291-301`, e.g., `FOREHAND_SLICE`, `DROP_SHOT`, `LOB`) diverges from `Point['shotType']` in `types.ts:113`. |
| **Unknown / Skipped / Unrecorded Points** | **§4.1** | `DBPoint.classification` is required (`db.ts:48`, `matchStore.ts:517`), and `ScoringInterface.tsx:1458-1470` offers **no "Skip / Unknown" option**. There is also no score-catch-up / missed-point marker. Violates *"Missing information must be stored as unknown/not recorded, not interpreted as 'did not happen.'"* |
| **Match Winner & Retirement/Forfeit Outcome** | §20, §24 | `finishMatch('PLAYER_FORFEIT' \| 'OPPONENT_FORFEIT')` (`matchStore.ts:1110-1134`) only updates in-memory `score` and sets `DBMatch.status = 'COMPLETED'`. `DBMatch` (`db.ts:5-19`) has no `winner` or `endReason` field, and incomplete `DBSet` rows are not finalized on forfeit. |
| **True Match Duration & Pause Intervals** | §20 | `DBMatch` has `date` (creation time) but no `startedAt`, `endedAt`, or `pausedDurationMs`. `SUSPENDED` rain delays (`matchStore.ts:1164-1193`) inflate `lastPoint - firstPoint`. |
| **Context Filters: Indoor/Outdoor, Weather, Location, Venue, Time-of-Day** | §12, §23 | `Match` in `types.ts:73-85` includes `location` and `indoor`, but `DBMatch` in `db.ts:5-19` drops them and omits `weather`, `venue`, and `tournamentName`. |
| **Player/Opponent Identity, Handedness, Style, UTR Context** | §12, §24, §58 | `DBMatch` stores only free-text `playerName`/`opponentName` (`db.ts:7-8`) — no `playerId`, `opponentId`, `opponentUtr`, `opponentHand`, or `opponentStyle`. Misspelled opponent names break Head-to-Head grouping. |
| **Rally Length Bucket / Court Location / Direction** | Phase 2 depth | No rally-length bucket (e.g., `1-4`, `5-8`, `9+`) or shot direction/zone on `DBPoint`. |
| **Multi-Observer Disagreements & Uncertainty Flag** | §14, §22 | `DBPoint` has no `observerId` or `uncertain` flag; `db.ts` has no `observations` table (`Observation` in `types.ts:137-144` and `ConflictResolutionUI.tsx` are unpersisted/unwired). |
| **Set Notes (§16.3), Player Reflections (§21), Learn Mastery (§39-40)** | §16.3, §21, §39 | `DBNote.scope` (`db.ts:60`) lacks `'SET'` and `'REFLECTION'`; no Dexie tables exist for reflections, lessons, quiz attempts, or mastery scores. |
| **Unused Enum Values** | Schema hygiene | `OPPONENT_WINNER` and `OPPONENT_FORCED_ERROR` (`types.ts:125-126`) are never emitted by `ScoringInterface.tsx`. |

---

### 1.3 Audit of `src/app/dashboard/match/[matchId]/page.tsx` & Current Stats/Timeline Code

1. **`src/app/dashboard/match/[matchId]/page.tsx` (Lines 1–113) is a completely hardcoded mock stub — zero real analytics exist:**
   - **Mock Data (`L13-29`):** Ignores `matchId` and Dexie completely; uses a `1200ms` `setTimeout` returning hardcoded `"Roger"` vs `"Rafa"`, `activeObservers: 2`, and fixed `score`.
   - **Tennis Point-Label Bug (`L82, L90`):** Computes `matchData.score.playerPoints * 15` and `matchData.score.opponentPoints * 15`. Since `playerPoints` is `3` (`L23`), it displays **`45` instead of `40`**, and has no tiebreak, deuce, or `AD` handling.
   - **Fake Insights (`L100-108`):** Hardcodes `"Win Probability: 62%"` and `"Last Point: Winner (Forehand)"`.
2. **`src/app/data/page.tsx` (`L1-10`) & `src/app/learn/page.tsx` (`L1-10`):** Both are 10-line Phase 2 / Phase 3 placeholders with zero Dexie reads or aggregation utilities.
3. **Bugs in Existing Live/Summary Components That Affect Analytics Trust:**
   - **Live Pressure Detection Bugs (`detectPressureContext`, `matchStore.ts:303-355`):**
     - *No-Ad bug (`L317-323`):* At `40-40` (`pp === 3 && op === 3`) in a `'no-ad'` match, `pp > op` is `false` and `pp >= 4` is `false` — `detectPressureContext` misses every No-Ad deciding break/set/match point!
     - *Hardcoded 6-game set (`L325-326`):* `score.playerGames >= 5` ignores custom `targetGames` (fires false `SET_POINT` at 5-4 in an 8-game pro set; misses `SET_POINT` at 3-2 in a 4-game short set).
     - *Not persisted:* `pressureContext` is only UI state; unless the user clicks `"Auto-flag as Critical"` (`PressurePrompt.tsx:77-88`), which only writes `'SYSTEM_DETECTED'` into `DBPoint.flags`, the specific context (`BREAK_POINT` vs `SET_POINT`) is lost in Dexie.
   - **Break-Point Conversion Metrics:** Completely missing everywhere in `src/`.
   - **Play-by-Play Chronological Sort Bug (`PlayByPlayTimeline.tsx:60-61, 171`):** Sorts `timeline` solely by `b.pointNumber - a.pointNumber`. Since `pointNumber` resets to `1` in every game (`matchStore.ts:572`), points across different games and sets interleave out of order.
   - **Critical vs. Review Flag Conflation (`matchStore.ts:579`, `FlaggedPointsSummary.tsx:55-66`):** `DBPoint.isCritical` is set to `1` for *any* flag (including `WORTH_REVIEWING`), and `FlaggedPointsSummary` sums `CRITICAL` and `SYSTEM_DETECTED` into the same `critical` bucket.
   - **Sync State Bug (`matchStore.ts:1235-1255`):** `syncPendingMatches` simulates a 200ms delay and marks `synced = 1` without actually uploading to any backend.

---

## 2. Phase 2 ("My Tennis") & Phase 3 ("Learn" + AI Coach) Architecture Without CV

### 2.1 Trustworthy Analytics & Coaching from Sparse Human Data + Voice Notes + Score States
Because CourtEdge is 100% local-first and non-CV (ADR-001, ADR-002), all intelligence must flow through a deterministic **Client-Side Analytics Pipeline** (`src/lib/analytics/`) before any AI prompt is built (**PRD §59: Structured data remains the source of truth**):

1. **Forgiving Dual-Denominator Accounting (PRD §4.1):**
   Every metric must separate:
   - `N_total`: Total points played (from score reconstruction).
   - `N_classified`: Points with a known classification (`classification !== 'UNKNOWN'`).
   - `N_shotTagged`: Points where `shotType` was recorded.
   - `N_certain`: Points without unresolved multi-observer conflicts (`!uncertain`).
   - **Rule:** Compute `UE% = PlayerUE / N_classified` (never `/ N_total` when points are skipped), and display coverage transparency whenever coverage `< 85%` (e.g., *"Based on 48/62 classified points (77%)"*). For unresolved observer conflicts (`PRD §14`), render point estimates from resolved/certain points alongside sensitivity bounds `[min%, max%]` if uncertain points matter.
2. **Score-State Replay Engine (`replayMatchTimeline`):**
   - Pure function taking `(DBMatch, DBSet[], DBGame[], DBPoint[])` ordered by `(setNumber, gameNumber, pointNumber)` and reconstructing exact pre-point score state `(playerPts, oppPts, playerGames, oppGames, playerSets, oppSets, isTiebreak, isDeuce, ad, server, pressureTag)` — fixing the `no-ad` and `targetGames` bugs simultaneously.
   - Automatically derives Break Points, Set Points, Match Points, Game Points, Lead States (`Ahead` / `Tied` / `Behind`), and Score Leverage $w_i$ retroactively for all existing matches.
3. **Deterministic Note & Voice-Transcript Tagging (Zero-LLM Client Extraction):**
   - Extend the tennis normalization dictionary already started in `useSpeechToText.ts:45-66` (`TENNIS_VOCAB`) and `ScoringInterface.tsx:16-54` (`QUICK_TAGS`) into a lightweight client-side taxonomy mapper extracting structured signals from `DBPoint.note` + `DBNote.text`:
     - **Shot/Error Cause:** `net_error`, `long`, `wide`, `late_prep`, `footwork`, `toss`, `second_serve`, `deep_return`, `approach`.
     - **Tactical/Mental Theme:** `tight_nerves`, `rushed`, `passive`, `attacked_bh`, `wind_sun`.
   - Correlate extracted note tags with **score state** (e.g., *"4 of 5 `#footwork` / `late` notes occurred in Set 2+"* or *"3 `#toss` notes occurred on Break Points"*), turning free-form parent/coach voice notes into objective, time-stamped evidence.
4. **PRD §59 Context-Scoped AI Coach & Closed Learning Loop (Phase 3):**
   - **Never send raw match arrays to an LLM.** Instead, the client computes a compact `AnalyticsContextPacket` (~400–800 tokens):
     - Player Profile (`utr`, `dominantHand`, `backhandType`, `primaryGoal`, `subGoals`, `selfIdentifiedWeaknesses` from `useProfileStore` at `src/stores/profileStore.ts:10-65`).
     - Match/Window KPIs with **sample sizes, Wilson CIs, and evidence tier labels**.
     - Top 5–8 highest-leverage points (with score context + notes + flags).
     - Player Reflection vs. Objective Stats delta (**PRD §21**: respectfully surface perception gaps, e.g., *"You felt your forehand broke down, while data shows 14/22 losses were return errors on opponent's serve"*).
   - Map verified weaknesses directly to Phase 3 `Learn` taxonomy (**PRD §29–35**: `Positioning`, `Shots`, `Serves`, `Strategy & Tactics`, `Mental Performance`, `Fitness`), displaying explicit *"Why recommended"* evidence (**PRD §4.4**), non-enforced practice cadence (**PRD §26**: *"Practice 5 sessions before reassessing"*), and `Helpful` / `Not Helpful` feedback (**PRD §28**).

---

### 2.2 Concrete Statistical Safeguards (PRD §4.2, §23, §25, §61)

1. **Wilson Score Confidence Intervals (95% CI) for All Proportions:**
   Replace raw percentages on small samples with Wilson score bounds (unlike Wald intervals, Wilson stays bounded in $[0,1]$ and remains valid for small $n$ and extreme proportions near $0\%$ or $100\%$):
   $$\text{CI}_{95} = \frac{\hat{p} + \frac{z^2}{2n} \pm z\sqrt{\frac{\hat{p}(1-\hat{p})}{n} + \frac{z^2}{4n^2}}}{1 + \frac{z^2}{n}}, \quad z = 1.96$$
   - Example: $3/5$ break points saved ($\hat{p}=60\%$) yields a 95% CI of **$[23.1\%, 88.2\%]$** — immediately signaling high uncertainty rather than claiming "60% clutch".

2. **Minimum Sample Thresholds ($n_{\min}$) Gate:**
   - **Single-match KPIs:** Suppress rate-based conclusions when $n < 15$ points (or $< 4$ break-point / deuce opportunities, or $< 3$ service games); show raw counts (`2/3 BP saved`) + *"Low sample"* pill.
   - **Multi-match / Career splits** (e.g., Clay vs. Hard, Forehand vs. Backhand winners): Require **$n \ge 30$ points** and **$\ge 2$ matches** in each bucket before surfacing a comparative callout.
   - **Data Coverage Gate (PRD §4.1):** If classified coverage `< 60%` in a match, mark tactical breakdown as *"Partial log"* and block AI from generalizing that match into long-term player tendencies.

3. **Evidence Tiering & Rolling-Window Trend Detection (PRD §4.2 & §25):**
   Maintain a 4-tier evidence classifier for every metric/weakness:
   - **Tier 0 — Insufficient ($n < n_{\min}$):** Display raw counts only; AI prohibited from recommending changes based on this metric.
   - **Tier 1 — Isolated / Match-Specific ($1\text{ match},\ n \ge n_{\min}$):** Cautious framing (*"In today's match against [Opponent]..."*); never updates permanent player profile.
   - **Tier 2 — Emerging Trend (Rolling last $3\text{–}5$ matches, $n_{\text{recent}} \ge 40$):** Compare recent window $\hat{p}_{\text{recent}}$ against prior baseline $\hat{p}_{\text{prior}}$ (all earlier matches or prior 5–10 matches) using a two-proportion $z$-test ($|z| \ge 1.645$, $p < 0.10$) **AND** a minimum practical effect size ($|\Delta| \ge 6\text{ percentage points}$), OR monotonic direction in $\ge 3$ consecutive matches.
   - **Tier 3 — Persistent Long-Term Tendency ($\ge 5\text{ matches},\ n \ge 100$):** Consistent elevation across $\ge 60\%$ of matches with Wilson CI lower bound exceeding target threshold (or two-proportion $p < 0.05$). Feeds into `PlayerProfile` focus areas and Learn curriculum prioritization.

4. **Score-Leverage Pressure Index Formula:**
   Assign each point $i$ a deterministic leverage weight $w_i$ from the replayed pre-point state:
   - $w_i = 1.0$: Neutral (`0-0`, `15-0`, `0-15`, `15-15`, `30-0`, `0-30`, `40-0`, `0-40`, early tiebreak $<4\text{-}4$)
   - $w_i = 1.6$: Pivot (`30-15`, `15-30`, `40-15`, `15-40` non-BP? note `15-40` for receiver is BP → gets BP tier; `40-15` serving is routine game point)
   - $w_i = 2.2$: Swing / Inflection (`30-30`, `40-30` server, `Deuce`, `Ad-In`, `Tiebreak 4-4+`)
   - $w_i = 3.0$: **Break Point / Break Point Against / No-Ad Deciding Point**
   - $w_i = 4.0$: **Set Point / Late Tiebreak ($\ge 5\text{-}5$)**
   - $w_i = 5.0$: **Match Point / Deciding-Set Break Point**

   Compute:
   - **Clutch Win Delta:** $\Delta_{\text{clutch}} = \frac{\sum_{i \in H} w_i \cdot \text{win}_i}{\sum_{i \in H} w_i} - \frac{\sum_{i \in L} w_i \cdot \text{win}_i}{\sum_{i \in L} w_i}$ where High Leverage $H = \{i : w_i \ge 2.5\}$ and Low Leverage $L = \{i : w_i < 2.0\}$ (gated at $|H| \ge 10$ points).
   - **Pressure Error Shift:** $\Delta_{\text{UE}} = \text{UE\%}_H - \text{UE\%}_L$ (reveals whether a player tightens up into unforced errors on big points vs. loses to opponent winners).

---

### 2.3 High-Value Non-CV Analytics Features Players Actually Care About

1. **Momentum Swing & Lead-Protection Tracker:**
   - Reconstructs point-by-point cumulative point differential and game streaks per set.
   - Surfaces **Lead Conversion %** (games won after leading `40-0`/`40-15`/`30-0`), **Comeback Holds** (games won after facing `0-30`/`15-40`), **Set-1-to-Match Conversion**, and **Post-Break Response** (how often the player holds immediately after breaking or breaks back immediately after being broken).
2. **Clutch / Pressure Profile & Error-Under-Pressure Split:**
   - Uses the Score-Leverage Index above to plot **Neutral vs. Pressure** win % and outcome mix (Winners / Forced Errors / Unforced Errors) side-by-side — directly answering *"Do I lose big points by choking (UE spike) or playing too passively (Opponent Winner spike)?"*
3. **Aggression-vs-Consistency Quadrant (Net Point Margin):**
   - Plots `(Winners + Aces + Opponent Forced Errors)` vs. `(Player Unforced Errors)` across matches and by game score state (Ahead vs. Behind). Shows whether a player's best wins come from high-margin consistency or aggressive shotmaking.
4. **Serve vs. Return Dominance Matrix:**
   - Quadrants of **Service Hold % / Serve Points Won %** vs. **Break % / Return Points Won %** across matches, surfaces, and opponent tiers — immediately diagnosing whether losses stem from serve vulnerability or passive returning.
5. **Set-by-Set Fatigue & Pace Drift Index:**
   - Uses `DBPoint.timestamp` + `setNumber`: compares Set 1 vs. Set 2 vs. Set 3/Match-TB on **UE% drift**, **Winner% drop**, **Service Hold% drop**, and **inter-point recovery time** — surfacing late-match physical/mental fade without any wearables or CV.
6. **Opponent Style Scouting & Head-to-Head Matrix (PRD §24 & §45):**
   - Once `opponentId` + lightweight style/hand tags (`Lefty`, `Counterpuncher/Pusher`, `Big Server`, `Net Rusher`) are added at setup, aggregates player performance *by opponent archetype* and *specific H2H history*, generating a 3-bullet **Pre-Match Brief** (PRD §45) backed by past notes & stats.
7. **Minimal-Friction Capture Upgrades (Highest Analytics ROI for Phase 1.5/2):**
   - Adding just **4 zero-friction capture improvements** unlocks virtually every missing PRD §20/§23 KPI while keeping courtside tapping $<2$ seconds:
     1. Wire `DOUBLE_FAULT` + `UNKNOWN/SKIP` into `ScoringInterface.tsx` (`CLASSIFICATIONS`) and separate `winner` vs. `whoErred` cleanly.
     2. Add an optional 1-tap `Forehand / Backhand / Net / Serve` chip on **Errors** (or optional `1st / 2nd Serve` toggle on point entry) to unlock PRD §4.4/§23 ("backhand unforced errors" & "1st/2nd serve %").
     3. Persist `endedAt`, `winner`, `endReason`, `playerId`, `opponentId`, `location`, `indoor`, `weather` on `DBMatch`, and add `uncertain` / `observerId` on `DBPoint`.
     4. Optional 1-tap **Rally Length Proxy** (`Quick ≤4 | Mid 5–8 | Long 9+`) — unlocks Serve+1 vs. Extended Rally dominance with zero CV.

