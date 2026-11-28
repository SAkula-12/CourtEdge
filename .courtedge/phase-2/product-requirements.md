# Phase 2 Product Requirements Document: My Tennis (`/data` + Match Detail)

**Owner:** Product Strategy (`courtedge-product-strategist`)
**Recipients:** CTO, UI/UX, Tech Lead, Data Analytics
**Status:** Specification Only — No Application Code Edited
**Codebase Grounding Verified:** `src/lib/db.ts`, `src/models/types.ts`, `src/stores/matchStore.ts`, `src/components/gametime/ScoringInterface.tsx`, `src/components/gametime/MatchSetupForm.tsx`, `src/lib/privacy.ts`, `src/app/data/page.tsx`, `src/app/dashboard/match/[matchId]/page.tsx`, `.courtedge/DECISIONS.md`, `.courtedge/PROJECT_STATUS.md`, `.courtedge/DESIGN_SYSTEM.md`, `.courtedge/SECURITY_POLICY.md`, `.courtedge/audits/development-roadmap.md`, `.courtedge/audits/05-data-and-analytics.md`.

---

## 1. Strategic Framing & Guardrails

- **Non-CV Differentiator (ADR-001 / ADR-002):** Phase 2 delivers a camera-free, local-first, zero-hardware match intelligence workspace backed exclusively by `CourtEdgeDB` (IndexedDB). Its competitive wedge over camera-dependent apps is immediate post-match clarity on **score-state pressure, momentum, serve/return hold-break balance, and user-tagged moments** with zero video upload or setup overhead.
- **Unvalidated Demand & No Commercial Claims (`development-roadmap.md`):** No CourtEdge customer segment has proven repeat retention or willingness to pay yet. Phase 2 must remain a **100% free local player capability** — no paywalls, no subscription prompts, no simulated cloud sync (`DBMatch.synced` must not be presented as cloud backup), and no claims of verified/official ratings.
- **Route & Security Boundary (ADR-010 / `SECURITY_POLICY.md` §3):**
  - Implement Phase 2 at **`/data`** (Overview, Match History, Performance Trends) and **`/data/[matchId]`** (Individual Match Analysis).
  - Keep `/dashboard/match/[matchId]` disabled (`<UnavailableView />`) as part of the contained prototype sharing surface.
  - Enforce local-first truthfulness and junior privacy (`formatDisplayName()` where profile name appears; no location/city surfaces; no unauthenticated sharing/export promises).

---

## 2. Core Player Jobs-to-be-Done (JTBD)

Phase 2 strictly exists to help a player (or adult parent/coach reviewing the device locally) answer three factual questions from recorded match logs:

| # | Core Question | Factual Scope Answered in Phase 2 | Explicit Boundary |
| --- | --- | --- | --- |
| **JTBD-1** | **What happened during my match?** | Truthful final outcome & completion reason, set-by-set/tiebreak scores, serve vs. return points & holds/breaks, point-by-point momentum & turning points, chronological play-by-play, flagged moments, and match/game/point notes. | Descriptive replay only. No simulated win probability, no match clock claims across suspended delays, no causal "why you lost" narratives. |
| **JTBD-2** | **What are my strengths and weaknesses?** | Factual descriptive splits: Winners vs. Unforced Errors vs. Forced Errors, Aggressive Margin, Ace counts, Winner Shot-Type mix, Service Hold % vs. Break %, and Pressure vs. Routine point outcomes — always paired with numerators, denominators, and sample-size labels. | Only metrics captured by `ScoringInterface.tsx`. No error shot-type breakdowns, no 1st/2nd serve %, no double faults, no AI weakness verdicts. |
| **JTBD-3** | **Am I making measurable progress over time?** | Cross-match descriptive trajectories across Completed matches: win/loss & set rates, surface splits, format splits, recent window (last 3–5 matches) vs. prior baseline for Serve Won %, Return Won %, Hold/Break %, Winner %, and UE %, gated by honest minimum-sample thresholds. | No automated coaching prescriptions, no causal trend interpretations, no multi-player mixing without player-name separation. |

---

## 3. Prioritized Feature Scope (`Must-Have` vs `Nice-to-Have` vs `Excluded`)

### 3.1 Route Architecture & Navigation
- **Must-Have:**
  - Replace `<UnavailableView />` at `/data` (`src/app/data/page.tsx`) with the My Tennis workspace.
  - Add `/data/[matchId]` for Individual Match Analysis (using `encodeURIComponent` / validated `matchId` boundaries per `SECURITY_POLICY.md` §1).
- **Nice-to-Have:**
  - From `ScoringInterface.tsx` finished match view (`phase === 'FINISHED'`), offer a secondary link `"View Match Analysis"` -> `/data/[matchId]` (resolving the `// Future: navigate to /recap/:matchId` comment without altering `matchStore.ts` scoring rules).
  - From `Home` (`src/app/page.tsx`) recent matches list, optionally link completed rows to `/data/[matchId]` (separate future UI polish if approved).
- **Excluded:** Re-enabling `/dashboard/match/[matchId]`, `/live-view`, `/live-score`, `/claim-match`, or any `/learn` links.

---

### 3.2 Overview (`/data` Top Summary)
- **Must-Have:**
  - **Local Scope Disclosure:** Subtle metadata line confirming *"Saved on this device"* (plus player-filter indicator if multiple distinct `playerName` values exist in `CourtEdgeDB` so two players scored on one device are not silently merged).
  - **Record Summary Strip (Completed Matches):** Completed W–L record (`completed` wins / losses, separating forfeits clearly or showing total matches logged alongside completed matches), Service Points Won %, Return Points Won %, Break Points Converted & Saved (raw `x/y` + `%` when `n >= threshold`), and Winner-to-Player-UE count/ratio — each with exact match/point denominators.
  - **Latest Completed Match Quick Card:** Direct 1-tap entry to `/data/[matchId]` for the most recent completed match (scoreline, opponent, surface, date, outcome status).
  - **Resumable / Open Match Banner (if `IN_PROGRESS` or `SUSPENDED` exists):** Factual notice (*"1 match in progress / suspended"*) linking to `/gametime` to resume, clarifying incomplete matches are excluded from career trend percentages.
- **Nice-to-Have:**
  - Player switcher pill at top of `/data` when `>1` normalized `playerName` exists in local `CourtEdgeDB` (defaults to matching `useProfileStore` name if present, else most frequent/recent `playerName`).
- **Excluded:** Readiness/strain scores, UTR/NTRP rating estimates, streak gamification badges, AI summary paragraphs, or fabricated demo KPIs.

---

### 3.3 Match History (`/data` Match List)
- **Must-Have:**
  - **Truthful Completion Statuses (mapped from `DBMatch.status`, `winner`, `completionReason`, `DBSet[]`):**
    - `COMPLETED` + `completionReason === 'COMPLETED'` (or legacy `COMPLETED` with clear set winner): **`Won`** or **`Lost`**.
    - `COMPLETED` + `completionReason === 'OPPONENT_FORFEIT'`: **`Won (Opponent forfeit)`**.
    - `COMPLETED` + `completionReason === 'PLAYER_FORFEIT'`: **`Lost (Forfeit)`**.
    - Legacy `COMPLETED` missing `winner` where set scores are tied/inconclusive: **`Completed (Result unclear)`** (never guess a winner).
    - `SUSPENDED`: **`Suspended (Paused)`** (with link to resume in `/gametime` + view partial log).
    - `IN_PROGRESS`: **`In progress`** (with link to `/gametime` + view partial log).
    - `ABANDONED` (`completionReason === 'CANCEL'`): **`Cancelled / Abandoned`**.
  - **Accurate Scoreline Formatting:**
    - Regular sets: e.g., `6–4, 3–6, 6–3`.
    - Set tiebreaks (`DBSet.tiebreak === true` and underlying tiebreak `DBGame`): render `7–6 (7–4)` using tiebreak point score, NOT just `7–6`.
    - 10-point match tiebreaks (`DBGame.isMatchTiebreak === true` or legacy deciding-set 1-game tiebreak): render `[10–8]` (or `10–8 Match TB`), **NEVER** `1–0`.
    - Forfeit/incomplete sets: render actual games won up to retirement/forfeit alongside the forfeit status badge.
  - **Filtering & Sorting:**
    - Filter by: **Status** (All / Completed / Incomplete or Cancelled), **Surface** (All / Hard / Clay / Grass / Other), **Format** (`BEST_OF_1` / `BEST_OF_3` / `BEST_OF_5` / Custom), and **Opponent search** (case-insensitive, trimmed text match against `DBMatch.opponentName`).
    - Sort by: **Date** (Newest / Oldest — default Newest), **Outcome** (Wins first / Losses first).
  - **Row Metadata:** Date, Opponent name, Set scoreline, Format & Surface, Status badge, and Point Coverage badge if low/zero points (`0 pts` / `Partial`).
- **Nice-to-Have:**
  - Head-to-head quick filter chip when tapping an opponent's name in a row (filters Match History & Trends to that normalized `opponentName`).
  - Point count & flagged-point count indicator per row.
- **Excluded:** Deleting/editing historical scores inside `/data` (keep Phase 2 read-only to avoid corrupting `CourtEdgeDB` integrity), public share buttons, or cloud sync badges.

---

### 3.4 Individual Match Analysis (`/data/[matchId]`)
- **Must-Have:**
  - **Match Header & Rule Context:** `playerName` vs `opponentName`, date, truthful status/forfeit badge, surface, format (`Ad`/`No-Ad`, `Full Set`/`10-pt Match TB`, `targetGames` if set, `firstServer`), and set-by-set score table (with tiebreak point scores).
  - **Core Match Box Score (Factual Counts & `%` with Denominators):**
    - Total Points Won (`x/N`, `%`).
    - Service Points Won (`x/N_srv`, `%`) and Return Points Won (`x/N_ret`, `%`) — computed strictly from `DBPoint.server` vs `DBPoint.winner` (works accurately across regular games AND tiebreaks).
    - Service Games Held (`held / completedServiceGames`, `%`) and Return Games Broken (`broken / completedReturnGames`, `%`) — computed strictly from **completed non-tiebreak `DBGame`s** (`!isTiebreak && !isMatchTiebreak && winner !== undefined`).
    - Point Outcome Breakdown (Player vs Opponent): **Aces**, **Winners**, **Forced Errors**, **Unforced Errors**, plus **Aggressive Margin** (`(Player Aces + Player Winners + Opponent Forced Errors) - Player Unforced Errors`).
    - **Winner Shot Breakdown (when `Player Winners > 0`):** Bar/row breakdown of `SHOT_TYPES` (`Forehand`, `Backhand`, `FH Slice`, `BH Slice`, `FH Volley`, `BH Volley`, `Overhead`, `Drop Shot`, `Lob`) with explicit label: *"Shot types are recorded for Winners only"*.
  - **Set-by-Set Breakdown:** Compact table switching/comparing Set 1, Set 2, Set 3 (Points Won, Serve Won %, Return Won %, Winners, Player UEs) so a player can see *what changed across sets* factually.
  - **Pressure Opportunities (Replay-Derived):** Break Points Faced / Saved (`x/y`), Break Points Created / Converted (`x/y`), Set Points Won/Faced, Match Points Won/Faced, and No-Ad Deciding Points Won (when `scoringFormat === 'no-ad'`), plus **Pressure vs. Neutral Points** win % and Winner/UE counts (when pressure sample meets minimum count, else raw `x/y` + `"Low sample"`).
  - **Momentum & Streaks:**
    - Cumulative point-differential chart (or set-by-set game/point progression) showing lead swings and break/tiebreak markers.
    - Factual streak & response facts: Longest consecutive points won, Longest consecutive games won, **Post-Break Response** (holds immediately after breaking serve; immediate break-backs after being broken — raw `x/y`), **Lead Protection** (games won after leading `40-0`, `40-15`, or `30-0` — raw `x/y`), and **Bounce-Back Point Win %** (point win % immediately following a Player Unforced Error).
  - **Chronological Play-by-Play Timeline:** Full match point log sorted strictly by `(setNumber, gameNumber, pointNumber)` with reconstructed pre-point score (`0-0`, `15-30`, `40-40 Deuce`, `Ad-In/Out`, tiebreak score), server indicator, outcome, shot type (if winner), flags, and point notes. Filterable to *All points* / *Flagged points* / *Break & Set/Match points*.
  - **Flagged Points & Notes Summary:** Correctly separates `CRITICAL`, `IMPORTANT`, `WORTH_REVIEWING`, and `SYSTEM_DETECTED` (fixing the historical conflation in `FlaggedPointsSummary.tsx`), and renders all `MATCH`, `GAME`, and `POINT` notes (`DBNote` + `DBPoint.note`) with accurate set/game/point provenance.
- **Nice-to-Have:**
  - **Active Point Span (Completed Non-Suspended Only):** If match was never suspended and has `>= 2` points, show *"Logged point span: X min (first to last point)"* — explicitly NOT labeled "Official match duration" and hidden/disclaimed on resumed matches.
  - **Local JSON/CSV Match Export:** Read-only download of a single match's stats/points *(Nice-to-Have only; requires `courtedge-security` review for CSV formula-injection escaping and `formatDisplayName()` rules before implementation)*.
- **Excluded:** AI post-match debrief text, causal explanations (*"You lost Set 2 because of footwork"*), simulated win-probability curves, shot placement heatmaps, serve speeds, or `/learn` drill links.

---

### 3.5 Performance Trends (`/data` Cross-Match Analytics)
- **Must-Have:**
  - **Trend Inclusion Rule:** Include **Completed** matches (`status === 'COMPLETED'`, excluding `ABANDONED`, `IN_PROGRESS`, `SUSPENDED`, and `0-point` matches from point-rate denominators; optionally allow user to toggle *"Include forfeited matches"* vs *"Full matches only"* or clearly footnote forfeits in point totals).
  - **Recent Window vs. Prior Baseline:** Compare the most recent window (e.g., **Last 3–5 eligible matches**) against **Prior Baseline** (all earlier eligible matches) across:
    - Match Win % & Set Win % (`x/y`)
    - Service Points Won % & Hold %
    - Return Points Won % & Break %
    - Point Outcome Profile (Player Winner + Ace rate vs. Player Unforced Error rate per point)
    - Break-Point Saved % & Break-Point Converted %
  - **Surface Breakdown:** Group by normalized surface (`Hard`, `Clay`, `Grass`, `Other / Unspecified`): matches played, W–L, Serve Won %, Return Won %, Player UE% — showing `"Low sample"` whenever bucket `< threshold`.
  - **Format Breakdown:** Group by format (`1 Set`, `Best of 3`, `Best of 5`, `Custom / Other`): matches played, W–L, Serve Won %, Return Won %.
  - **Simple Trajectory View:** Match-over-match chronological chart/table (e.g., last 10–20 matches) showing Serve Won %, Return Won %, and Winner-vs-UE ratio per match so players see directional progression without black-box scores.
  - **Honest Sample-Size & Uncertainty Presentation:** Every single trend card/split MUST show `(N matches, P points)`. Below minimum sample thresholds (Section 4), render raw counts + `"Low sample"` pill and **suppress** directional trend arrows (`↑`/`↓`) or comparative strength/weakness badges!
- **Nice-to-Have:**
  - **Opponent Head-to-Head Summary Table:** Groups by case/whitespace-normalized `opponentName` (with note: *"Grouped by exact opponent name logged"*), showing W–L, last played, and Serve/Return Won %.
  - **Set-by-Set Progression Across Matches (Fatigue/Adjustment Split):** Set 1 vs. Set 2 vs. Deciding Set aggregate Serve Won % & Player UE% across Best-of-3 matches (gated at `>= 3` multi-set matches).
  - **Strengths & Weaknesses Descriptive Snapshot:** Deterministic, non-causal summary bullets strictly citing verified multi-match gaps (e.g., *"Service Hold Rate: 72% (18/25 games across 4 matches) vs. Return Break Rate: 28% (7/25 games)"*), strictly suppressed unless sample threshold is met.
- **Excluded:** Causal attribution, time-series forecasting, UTR projection, AI "focus area" overrides to `profileStore`, or practice prescriptions.

---

### 3.6 Empty, Incomplete, Legacy & Error States
- **Must-Have:**
  - **Zero Matches (`db.matches.count() === 0`):** Clean Precision Athletic empty state explaining that recorded matches will appear here automatically, with primary CTA -> `/gametime` (`"Start a match"`).
  - **Only Incomplete / 0-Point / Cancelled Matches:** Render those matches in Match History with truthful statuses (`In progress`, `Suspended`, `Abandoned`), while showing an honest Overview/Trends empty state: *"Complete a match with recorded points to view trends."*
  - **Low-Sample Match (`< 15` points, e.g., early forfeit):** Show full raw point counts and set/game record, display `"Low sample (< 15 pts)"` qualifier, and suppress comparative tactical callouts.
  - **Legacy Records (Pre-ADR-009):**
    - Missing `DBMatch.winner` / `completionReason` -> infer from completed `DBSet.winner` counts; if inconclusive, show `"Completed (Result unclear)"`.
    - Missing `DBMatch.targetGames` -> derive via `parseTargetGames(format)`; if custom text format cannot be parsed (e.g., `""` or unknown custom label), still compute point/game/outcome stats accurately and label Set-Point replay as unavailable/best-effort.
    - Legacy deciding tiebreak where `isMatchTiebreak` is absent on `DBGame` (`set.tiebreak && gameNumber === 1` in deciding set) -> apply `recoverActiveMatch`'s fallback rule consistently when rendering scorelines.
  - **Non-existent `/data/[matchId]` or IndexedDB Read Error:** Plain-language error/not-found view with safe recovery CTA back to `/data` (never expose raw error objects or stack traces).
- **Nice-to-Have:**
  - Quick diagnostic badge if multiple matches share nearly identical opponent names differing only by case/trailing spaces (handled automatically via trimmed case-insensitive normalization for grouping while displaying the recorded casing).
- **Excluded:** Synthetic/sample/demo match data buttons (`"Load demo match"`) or fabricated placeholder charts.

---

## 4. Data Fidelity, Statistical Honesty & Measurement Contract

*Critical implementation rules for Analytics & Tech Lead grounded in `src/lib/db.ts`, `src/stores/matchStore.ts`, and `src/components/gametime/ScoringInterface.tsx`:*

1. **Exact Point Classification Polarity Contract:**
   - `ScoringInterface.tsx` emits ONLY 4 values in `CLASSIFICATIONS`: `ACE`, `WINNER`, `FORCED_ERROR`, `UNFORCED_ERROR`.
   - **Player positive plays:** `(winner === 'PLAYER' && classification in ['ACE', 'WINNER', 'FORCED_ERROR'])` — note that `FORCED_ERROR` won by `PLAYER` means the **opponent** made a forced error under pressure from the player; `UNFORCED_ERROR` won by `PLAYER` is an **opponent unforced error**.
   - **Player errors:** `(winner === 'OPPONENT' && classification === 'UNFORCED_ERROR')` = **Player Unforced Error**; `(winner === 'OPPONENT' && classification === 'FORCED_ERROR')` = **Player Forced Error**.
   - Defensive handling: map legacy/enum `OPPONENT_WINNER` (`winner === 'OPPONENT'`) and `OPPONENT_FORCED_ERROR` cleanly if encountered, and if an unknown string appears, bucket it as `Other / Unclassified` without breaking totals.
2. **Winner-Only `shotType` Contract:**
   - `selectClassification` (`matchStore.ts:535`) only enters `SHOT_DETAIL` for `WINNER` / `OPPONENT_WINNER`.
   - **NEVER** compute or display shot-type breakdowns for Unforced Errors or Forced Errors. Always label shot-type charts *"Winner Shot Types"*.
3. **Score-State Replay Contract (`replayMatchTimeline`):**
   - Sort sets by `setNumber`, games within set by `gameNumber`, points within game by `pointNumber`.
   - Reconstruct pre-point score deterministically using `DBMatch.scoringFormat` (`'ad'` default if absent), `targetGames`, `DBGame.isTiebreak`, `DBGame.isMatchTiebreak`, `DBGame.tiebreakTargetPoints`.
   - Fix `matchStore.ts`'s historical live-state omission where `pressureContext` wasn't persisted separately from manual flags: replay gives accurate `BREAK_POINT`, `BREAK_POINT_AGAINST`, `SET_POINT`, `MATCH_POINT`, `NO_AD_DECIDING_POINT`, `GAME_POINT`, and `LEAD_STATE` (`40-0`, `40-15`, `30-0`, `0-30`, `15-40`) retroactively across all matches.
4. **Serve/Return & Hold/Break Contract:**
   - **Serve Points Won % / Return Points Won %:** Use `DBPoint.server` vs `DBPoint.winner` across ALL points (regular + tiebreak).
   - **Service Hold % / Break %:** Use **non-tiebreak completed games only** (`!game.isTiebreak && !game.isMatchTiebreak && game.winner !== undefined`), and determine server using `game.server` (or `firstPoint.server` if `game.server` drifted on a rare mid-game `switchServer` edge case — document rule with Tech Lead).
5. **Minimum Sample Thresholds (Honesty Gates):**
   - **Single-match rate qualification:** Show raw `x/y` counts always; show `%` with `"Low sample"` badge when denominator `< 15` points (or `< 4` pressure/break opportunities, or `< 3` service games).
   - **Cross-match comparison / Trend arrow / Strength-Weakness highlight:** Require **`>= 2` completed matches AND `>= 30` points** per bucket (e.g., Hard vs Clay, Recent Window vs Prior Baseline) before displaying directional deltas (`+X%` / `↑` / `↓`) or surfacing a factual descriptive highlight. Below threshold, display raw counts and `"Need >= 2 matches & 30 pts for comparison"`.
   - **Recent Window Definition:** Default recent window = last **3** (or up to **5**) completed matches when total completed matches `>= 4` (so at least 1+ matches remain in prior baseline; best comparative reliability starts when recent `>= 3` matches and prior `>= 2` matches, else show single timeline without prior-delta arrow!).

---

## 5. Explicit Exclusions / Anti-Scope

The following MUST NOT be built, mocked, linked, or implied in Phase 2:
1. **No Phase 3 AI Coaching / Prescriptions / `/learn` Links:** No LLM API calls, no generated coaching paragraphs, no automated drill recommendations, no `AIAssistantButton` triggers, no links to `/learn`.
2. **No Computer Vision (ADR-001):** Zero camera/video upload, stroke/pose analysis, or CV dependencies.
3. **No Causal Claims or Predictive Models:** Never output *"You lost because..."*, *"Win probability"*, *"Clutch rating score"*, or *"Projected UTR"*.
4. **No Unsupported Metrics:** Strictly **NO** Serve Speed, Shot Placement / Court Zones, 1st Serve %, 1st Serve Won %, 2nd Serve Won %, 1st/2nd Return Won %, Rally Length, or Structured Double Faults (even though `DOUBLE_FAULT` exists in `PointClassification` enum and `#DoubleFault` exists as an optional text quick tag, `ScoringInterface.tsx` does not record structured double faults!).
5. **No Fabricated Demo Data:** Zero hardcoded matches, simulated live feeds, or synthetic stats.
6. **No Unhardened Social / Sync / Youth Features:** No cross-device sharing links, no `MatchShareModal`, no cloud sync indicators, no public player profiles, no minor location display.

---

## 6. Action Briefs by Team Role

### For UI/UX (`courtedge-ui-ux`)
- Design `/data` and `/data/[matchId]` strictly within `.courtedge/DESIGN_SYSTEM.md` (**Precision Athletic**: Carbon/Chalk tokens, `Performance Lime` / `Court Green` primary accents, `tabular-nums` for all scores/metrics/percentages, flat rows before nested cards, zero decorative gradients/glows/sparkles).
- Ensure 375px mobile through 1440px desktop parity and both dark/light outdoor contrast.
- Give sample-size pills (`Low sample`, `x/y`), truthful status tags (`Won (Opponent forfeit)`, `Suspended`, `Abandoned`), and the Winner-only shot breakdown caveat clear typographic hierarchy without clutter.
- Include explicit visual specs for: Empty state, Partial/In-progress state, Low-sample state, Populated `/data` Overview + History + Trends, and Populated `/data/[matchId]` Detail.

### For Tech Lead (`courtedge-tech-lead`)
- Keep Phase 2 **read-only against `CourtEdgeDB` and zero-diff against `src/stores/matchStore.ts`** (protect scoring invariants!). Put pure analytics/replay functions in `src/lib/analytics/` (e.g., `replay.ts`, `matchMetrics.ts`, `trends.ts`, `matchStatus.ts`).
- Enforce route & security separation: build `/data` and `/data/[matchId]`; keep `/dashboard/match/[matchId]` disabled per `SECURITY_POLICY.md` §3. Validate `matchId` route params cleanly and use `formatDisplayName()` for any profile-derived display.
- Handle legacy `CourtEdgeDB` records cleanly (missing `winner`, `completionReason`, `targetGames`, `isMatchTiebreak`, custom string surfaces/formats).
- Consider optionally adding a clean link from `ScoringInterface.tsx`'s finished state (`phase === 'FINISHED'`) -> `/data/[matchId]` only if approved in UI scope, without changing `matchStore` persistence.

### For Data Analytics (`courtedge-data-analytics`)
- Implement deterministic `replayMatchTimeline(match, sets, games, points)` first as the single pure source of truth powering `/data/[matchId]` and `/data` aggregations, fixing chronological `(setNumber, gameNumber, pointNumber)` ordering, No-Ad deciding points, custom `targetGames`, tiebreak scorelines (`7–6 (x–y)` and `[10–8]`), and separating `CRITICAL`/`IMPORTANT`/`WORTH_REVIEWING`/`SYSTEM_DETECTED` flags.
- Implement the exact polarity rules (`FORCED_ERROR` / `UNFORCED_ERROR` attributed to loser via `winner`), Winner-only `shotType` aggregation, non-tiebreak game filter for Hold/Break %, and strict Minimum Sample Threshold gates (`n < 15` match / `n < 30 & < 2 matches` cross-match).
- Write comprehensive Node unit tests covering: empty DB, legacy matches without `winner`/`targetGames`, forfeits & cancellations, 10-point match tiebreaks, No-Ad deciding points, tiebreak server rotation (`DBPoint.server`), flag separation, and low-sample suppression.
