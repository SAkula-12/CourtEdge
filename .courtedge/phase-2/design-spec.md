# CourtEdge Phase 2 UI/UX Specification: My Tennis (`/data` & `/data/[matchId]`)

**Author:** Principal UI/UX Designer (`courtedge-ui-ux`)
**Standards Applied:** `.courtedge/DESIGN_SYSTEM.md` (Precision Athletic), `.courtedge/analytics-measurement-contract.md`, `.courtedge/SECURITY_POLICY.md`, `src/app/globals.css`
**Scope:** Local-first IndexedDB analytics UI (`CourtEdgeDB`). Zero CV, zero fabricated metrics, zero decorative gradients/glows/emojis.

---

## 0. Cross-Cutting UX & Architecture Notes for `courtedge-frontend` / CTO

1. **Active Nav State on Detail Routes (`src/components/Navigation.tsx`):**
   - Currently `Navigation.tsx:71` uses `aria-current={pathname === href ? "page" : undefined}`.
   - Update to `pathname === href || (href === "/data" && pathname.startsWith("/data/"))` so `/data/[matchId]` keeps **My Tennis** highlighted in both the 184px desktop rail and mobile bottom bar.
2. **Direct Resume Friction Fix (`src/app/gametime/page.tsx`):**
   - `/gametime` auto-recovers `IN_PROGRESS` matches on mount (`recoverActiveMatch()`), and lists `SUSPENDED` matches in `IDLE`.
   - Linking to `/gametime` works immediately; optionally support `/gametime?matchId=<encodedId>` (validated against `db.matches` at boundary per `SECURITY_POLICY.md`) so clicking **Resume** on a specific `SUSPENDED` match opens directly into `ScoringInterface`.
3. **Typography & Layout Guardrails (`src/app/globals.css`):**
   - Use `.ce-page` (`max-width: 1056px`), one `h1.ce-title` (`24–32px`), section `h2` (`16–20px`), body (`14–16px`), metadata (`12–13px`), `font-variant-numeric: tabular-nums lining-nums` on all scores, ratios, counts, and timestamps.
   - Prefer flat hairline-divided rows (`border-block: 1px solid var(--ce-border)`) and clean `<table>` grids over nested bordered cards.
   - All interactive controls (tabs, filter chips, selects, row links, chart point triggers, retry buttons) must meet `min-height: 44px` (`min-width: 44px` for icon controls) and expose `:focus-visible` (`2px solid var(--ce-focus)`).
4. **Privacy & Local-First Truthfulness (`SECURITY_POLICY.md`):**
   - Scope label `"On this device · Stored in this browser"` must be visible in the `/data` header. Never imply cloud sync or backup.
   - Never log match/player names or raw IndexedDB errors. Sanitize/escape all `DBMatch`, `DBPoint.note`, and `DBNote.text` strings via standard React JSX text rendering (never `dangerouslySetInnerHTML`).
   - Validate `matchId` param at `/data/[matchId]` route boundary (`string`, `1..128` chars) and wrap query/route interpolation with `encodeURIComponent`.

---

## 1. `/data` — My Tennis Page Layout & Information Hierarchy

### 1.1 Header & Local Scope Controls
Rendered inside `<div className="ce-page">`:

1. **Top Header Row** (`flex flex-wrap items-baseline justify-between gap-2 mb-4`):
   - `<h1 className="ce-title">My Tennis</h1>`
   - Scope indicator (`.ce-kicker` / `.ce-muted`): `"On this device · Local browser storage"`
2. **Open / Resumable Match Banner** (conditional: shown above tabs whenever $\ge 1$ `IN_PROGRESS` or `SUSPENDED` match exists in `CourtEdgeDB`):
   - Uses `.ce-home-start` / `.ce-banner-resume` pattern (`border-block: 1px solid var(--ce-border); border-left: 3px solid var(--ce-accent)`).
   - Content: Status badge (`In progress` or `Suspended`), `playerName vs opponentName`, current set/game scoreline (`Set 2 · 4–3`), date/surface metadata.
   - Actions: Primary link `.ce-primary.ce-action` -> `"Resume in GameTime"` (`/gametime`) + Secondary link `.ce-secondary.ce-action` -> `"Match stats"` (`/data/[matchId]`, shown if `points > 0`).
   - If multiple `SUSPENDED` matches exist, banner features the most recent active/suspended match and notes `"1 other paused match"` linking to Match History.
3. **Scope & Filter Bar** (`.ce-filter-bar`, flat `border-block: 1px solid var(--ce-border)` strip):
   - **Player Filter (`<select className="ce-field">`):** Rendered **only when $\ge 2$ distinct trimmed/normalized `playerName` values** exist across `db.matches` (`All players` + unique names). Hidden when 0 or 1 player exists to eliminate dead UI.
   - **Status Inclusion Toggle (`role="group" aria-label="Match status scope"`):**
     - Three `44px` segmented buttons (`.ce-segmented`):
       1. `Completed + Active` *(Default per Contract §4)* — includes `COMPLETED` (non-cancelled), `IN_PROGRESS`, and `SUSPENDED` for point/game metrics; Match W–L remains decided `COMPLETED` only.
       2. `Completed only` — `COMPLETED` (non-cancelled) only.
       3. `All recorded` — adds `ABANDONED` (`CANCEL` / legacy) to point/game metrics.
     - Single-line helper note below toggle (`.ce-muted text-xs`): `"Match W–L counts decided completed matches only. Active and abandoned matches never alter W–L."`
   - **Dimension Filters (Date, Surface, Format, Opponent):**
     - **Mobile (`375px–767px`):** Collapsed inside a native `<details className="ce-filter-disclosure">` or controlled disclosure button (`aria-expanded`) labeled `"Filters"` + active filter count badge (e.g., `"Filters (2)"`), plus `"Clear"` button when active. Prevents 5 stacked dropdowns from pushing KPIs below the fold on 375px screens.
     - **Tablet/Desktop (`768px–1440px`):** Always-visible responsive grid (`grid-cols-2 lg:grid-cols-4 gap-2`):
       - **Date Range:** `All time` (default) | `Last 7 days` | `Last 30 days` | `Last 90 days` | `This year` | `Custom` (reveals `From` / `To` `<input type="date" className="ce-field">` pair).
       - **Surface:** `All surfaces` | `Hard` | `Clay` | `Grass` | dynamic normalized custom surfaces | `Unspecified`.
       - **Format:** `All formats` | `Best of 1` | `Best of 3` | `Best of 5` | dynamic custom strings | `Unspecified`.
       - **Opponent:** `All opponents` | case-normalized unique `opponentName` values sorted alphabetically.
4. **Primary Section Navigation (`role="tablist" aria-label="My Tennis views"`):**
   - Sticky-free horizontal `.ce-tabs` bar with `44px` min-height tabs:
     - `Overview`
     - `Match History` *(with count, e.g., `Match History (12)`)*
     - `Performance Trends`
   - Sync selected tab to URL `?tab=overview|history|trends` via `router.replace(..., { scroll: false })` so browser Back from `/data/[matchId]` restores the user's tab. Support Left/Right/Home/End keyboard navigation per WAI-ARIA Tabs pattern.

---

### 1.2 Tab 1: Overview (`role="tabpanel"`)

Strictly separates **Match-Level Outcomes** from **Point-Level Performance** (Contract §0.3 & §3.1).

#### A. Latest Completed Match Quick Link (top of Overview when $\ge 1$ completed match exists in scope)
- Flat `.ce-panel` or hairline-bounded row (`border-block: 1px solid var(--ce-border)`):
  - Kicker: `"Latest completed match"` · Date (`<time>`) · Surface · Format
  - Main line: `playerName vs opponentName` · Set scoreline (`6–4, 7–6 (7–4)`) · Truthful outcome badge (`Won` / `Lost` / `Won (Opponent forfeit)` / etc.)
  - Right/bottom action (`min-h-11`): `"View breakdown"` `<Link href="/data/[id]">` with `ArrowRight`.

#### B. Match Record & Set/Game Summary (`aria-labelledby="overview-match-record"`)
- Section heading: `Match record` + scope note `Decided completed matches only`.
- **Primary Stat Strip (`.ce-stat-strip`, 4 columns on `>=768px`, 2x2 on `375px`, flat 1px dividers):**
  1. **Match W–L:** e.g. `8–3` (large `clamp(1.5rem, 3vw, 2rem)` tabular numeral) · Subtext: `Win %: 72.7%` (or `—` if `0–0`). If `forfeitWins + forfeitLosses > 0`, show `incl. 1 opp. forfeit / 1 forfeit`.
  2. **Sets W–L:** e.g. `17–8` · Subtext: `68.0%` (`—` if `0–0`). Footnote/tooltip behavior: factual completed sets only (incomplete sets on forfeits excluded).
  3. **Games W–L:** e.g. `118–84` · Subtext: `58.4%` (`—` if `0–0`). Excludes 10-pt match tiebreaks; set tiebreaks count as `1` game.
  4. **Scope Breakdown:** e.g. `11 decided` · `1 suspended · 1 abandoned` (only shows non-zero incomplete buckets; never mixes into W–L).

#### C. Point-Level Performance Summary (`aria-labelledby="overview-point-perf"`)
- Section heading: `Point-level performance` + metadata `Across 12 matches · 648 logged points` (notes `"Includes active/suspended matches"` if any are in scope).
- **Serve / Return / Overall Stat Strip (`.ce-stat-strip`, flat hairline rows):**
  1. **Total Points Won:** `53.4%` (`346/648`) · `95% CI: 49.6%–57.2%` (`Low sample` badge if `N_total < 15`).
  2. **Service Points Won:** `58.9%` (`191/324`) · `Hold %: 73.1%` (`38/52` games) (`Low sample` if `< 15` pts or `< 3` games).
  3. **Return Points Won:** `47.8%` (`155/324`) · `Break %: 37.3%` (`19/51` games).
  4. **Points Dominance Ratio:** `1.16` (if `N_total >= 30`, `SvcPtsLost > 0`, `RetPts > 0`; else `—` with `"Needs ≥30 pts"`).
- **Shotmaking & Classification Coverage Row (flat 2-col table or key-value list):**
  - `Aces`: `18` (`5.6%` of `324` classified serve pts)
  - `Winners`: `94` (`15.2%` of `618` classified pts)
  - `Forced Errors Drawn`: `72` (`11.7%`)
  - `Player Unforced Errors`: `108` (`17.5%`)
  - `Winner-to-UE Ratio`: `1.04` (`112 W+Ace / 108 UE`, or `—` if `UE = 0`)
  - `Net Aggression Margin`: `+76` (`(W + Ace + FE Drawn) − Player UE`)
  - **Classification Coverage Bar/Line:** `618 / 648 points classified (95.4%)`.
    - If `60% <= coverage < 85%`: inline notice `"Based on 618/648 classified points (unclassified points excluded from shot rates)."`
    - If `coverage < 60%`: `.ce-badge-warning` `"Partial log (<60% classified)"` + note that low-coverage matches are excluded from career Winner/UE rate callouts.

---

### 1.3 Tab 2: Match History (`role="tabpanel"`)

- **Controls Row:** Match count (`Showing 12 matches`), Sort `<select className="ce-field">` (`Newest first` default | `Oldest first`).
- **Flat Semantic List/Table (no floating cards):**
  - **Desktop (`>=768px`):** Semantic `<table className="ce-data-table">` inside `.ce-table-wrap` (`tabIndex={0}` when overflowing):
    - Columns (`<th scope="col">`): `Date`, `Matchup`, `Score`, `Surface / Rules`, `Points`, `Status`, `Actions`.
  - **Mobile (`375px–767px`):** Flat stacked `<ul className="ce-match-list">` (`divide-y divide-[var(--ce-border)]`), each row `min-h-[64px]` with full-width tap link to `/data/[matchId]` and a separate `44px` `"Resume"` link when applicable (never nest `<a>` inside `<a>`!).
- **Exact Truthful Status Badges (`.ce-badge` + text, zero color-only meaning):**
  - `Won` → `.ce-badge-success`
  - `Lost` → `.ce-badge-danger`
  - `Won (Opponent forfeit)` → `.ce-badge-success`
  - `Lost (Forfeit)` → `.ce-badge-danger`
  - `Completed (Result unclear)` → `.ce-badge-warning`
  - `Suspended` → `.ce-badge-warning`
  - `In progress` → `.ce-badge-accent`
  - `Abandoned` → `.ce-badge-muted`
- **Scoreline Formatting (`tabular-nums`):**
  - Standard sets: `6–4, 6–3`
  - Set tiebreak: `7–6 (7–4)` (en-dash `–`, tiebreak score in parentheses when tiebreak points exist, else `7–6`)
  - 10-point match tiebreak: `6–4, 3–6, [10–8]`
  - Incomplete/forfeit with no completed games: `—` (or partial `3–2 (susp.)`)
- **Row Qualifiers & Actions:**
  - Surface + Format metadata (`Hard · Best of 3 · No-Ad`) — falls back to `Unspecified surface` if empty.
  - Points column: `84 pts` + secondary pills when applicable:
    - `0 pts logged` (`.ce-badge-muted`) when `N_total === 0`
    - `Low sample` (`.ce-badge-warning`) when `0 < N_total < 15`
    - `Partial log` (`.ce-badge-warning`) when `N_total > 0` and classification coverage `< 60%`
  - Links:
    - Primary: `"Details"` (`<Link href={`/data/${encodeURIComponent(m.id)}`}>`, `min-h-11`)
    - Secondary (only for `IN_PROGRESS` / `SUSPENDED`): `"Resume"` (`<Link href="/gametime">` or `/gametime?matchId=...`, `min-h-11`)

---

### 1.4 Tab 3: Performance Trends (`role="tabpanel"`)

#### A. Recent Window vs. Prior Baseline (`aria-labelledby="trends-window"`)
- **Controls:** Window selector (`.ce-segmented`): `Last 3 vs Prior 3` *(default)* | `Last 5 vs Prior 5`.
  - Uses chronological matches `(date DESC, id DESC)` with `>= 1` logged point.
- **Comparison Table (`<table className="ce-data-table">`):**
  - Columns: `Metric`, `Recent (N matches / M pts)`, `Prior (N matches / M pts)`, `Shift`.
  - Rows: `Total Points Won %`, `Service Points Won %`, `Return Points Won %`, `Service Hold %`, `Return Break %`, `Ace + Winner Rate`, `Player Unforced Error Rate`.
  - Cell format: `58.2%` on primary line, `85/146 · CI 50–66%` on secondary line (`tabular-nums`).
  - **Strict Statistical Gating (Contract §3.5):**
    - Render directional delta badge (e.g., `.ce-badge-success` `"+8.4 pp · Notable rise"` or `.ce-badge-danger` `"-7.1 pp · Notable drop"`) **ONLY IF** ALL 4 hold:
      1. `n_recent >= 40` points and `>= 2` matches
      2. `n_prior >= 40` points and `>= 2` matches
      3. Two-proportion $|z| \ge 1.645$ ($p < 0.10$)
      4. $|\Delta| \ge 6.0\text{ percentage points}$
    - Otherwise render neutral muted `Δ` (or `—` if either window is empty) + helper text `"No statistically reliable shift"` / `"Needs ≥40 pts & ≥2 matches per window"`.

#### B. Chronological Trajectory Chart + Accessible Tabular Alternative (`aria-labelledby="trends-trajectory"`)
- Plots matches with `>= 1` logged point chronologically (oldest left -> newest right).
- **Series Controls (`.ce-segmented`):** `Total Points %` (default) | `Serve Points %` | `Return Points %`.
- **SVG Chart Spec (`.ce-chart-frame`):**
  - Responsive `viewBox="0 0 720 240"`, clean horizontal gridlines at `0%`, `25%`, `50%` (dashed stronger baseline), `75%`, `100%`.
  - **Visual encoding:** `2px` polyline (`--ce-accent`), vertical `95% Wilson CI` whisker lines per match (`--ce-text-muted`, `1.5px`, caps at CI bounds) so small-sample matches visibly show wide uncertainty instead of false precision.
  - Each match point has a keyboard-focusable hit target (`<circle>` + accessible `<button>` overlay or SVG `<a>`/`<g tabIndex={0}>` with `aria-label="Oct 12 vs Alex M.: 54.8%, 40 of 73 points, 95% CI 43% to 66%"`).
  - Focusing/hovering/tapping a point updates an inline status readout directly beneath the chart (`aria-live="polite"`): Date, Opponent, Outcome, `k/n`, `%`, and `95% CI`.
- **Tabular Alternative (Mandatory WCAG AA parity):**
  - Paired `"View trajectory table"` disclosure button (`aria-expanded`) immediately below the readout — or rendered cleanly below on desktop — showing `<table className="ce-data-table">` with `Date`, `Opponent`, `Outcome`, `k/n`, `Win %`, `95% CI`.

#### C. Surface & Format Splits (`aria-labelledby="trends-splits"`)
- Two flat tables (`Surface splits` and `Format splits`):
  - Columns: `Bucket`, `Matches (W–L)`, `Points (k/n)`, `Pts Won %`, `Svc %`, `Ret %`, `Hold %`, `Break %`.
  - **Low-sample gate:** Any bucket with `< 2` matches OR `< 30` points renders values muted and appends `.ce-badge-warning` `"Low sample (needs ≥2 matches & 30 pts)"`. Never display "Best surface" or "Worst surface" callouts on low-sample buckets.

#### D. Opponent Head-to-Head Summary (`aria-labelledby="trends-h2h"`)
- Grouped by trimmed, case-normalized `opponentName`.
- Columns: `Opponent`, `Matches (W–L)`, `Sets (W–L)`, `Points Won % (k/n)`, `Last Played`, `Action`.
- Includes `"Low sample"` pill when `< 2` matches or `< 30` points.
- `Action` button (`min-h-11`): `"Filter"` -> applies that opponent to the `/data` opponent filter and switches to `Match History`.

---

## 2. `/data/[matchId]` — Match Detail Layout

Rendered inside `<div className="ce-page">`.

### 2.1 Top Navigation & Match Header
1. **Back Bar:** `<Link href="/data" className="ce-secondary ce-action">` `"← My Tennis"` (`min-h-11`).
2. **Match Header:**
   - `<h1 className="ce-title">{playerName} vs {opponentName}</h1>`
   - Metadata line (`.ce-muted text-sm`): `<time>` date · `Surface` · `Format` · `Scoring: Ad / No-Ad` · `3rd Set: Full / 10-pt TB` · `First server: {name}`.
   - Outcome badge (`Won`, `Lost`, `Won (Opponent forfeit)`, `Suspended`, etc.) + `"Resume in GameTime"` (`.ce-primary.ce-action`) if `IN_PROGRESS` or `SUSPENDED`.
   - **Data Quality / Coverage Notice** (conditional, flat `.ce-panel-raised` row with `--ce-warning` border):
     - Shown if classification coverage `< 85%` (`"Based on 48/62 classified points (77%)"`; `"Partial log"` if `< 60%`), OR if `integrity.orphanedRecords > 0`, OR if `outcomeSource === 'INFERRED_SETS'`.
3. **Set-by-Set Box Score Table (`.ce-scoreboard` adaptation):**
   - Semantic `<table>` with `tabular-nums`:
     - Header: `Player` | `Set 1` | `Set 2` | `Set 3` | `Sets`
     - Rows: `playerName` and `opponentName`.
     - Tiebreak formatting: `7–6 (7–4)` (or `7–6` if tiebreak point count unavailable); 10-pt match tiebreak: `[10–8]` with header `Match TB`.
     - Textual winner badge/indicator (`Won` / `Winner` or `aria-label`, never color-only).

### 2.2 Core Box Score & Serve/Return Split (`aria-labelledby="detail-box-score"`)
- Flat semantic comparison `<table>` (`Metric | {playerName} | {opponentName}`):
  - `Total Points Won`: `42/78 (53.8%)` vs `36/78 (46.2%)` + `Low sample` if `N_total < 15`.
  - `Service Points Won`: `24/40 (60.0%)` vs `20/38 (52.6%)` + `Low sample` if denominator `< 15`.
  - `Return Points Won`: `18/38 (47.4%)` vs `16/40 (40.0%)` + `Low sample` if denominator `< 15`.
  - `Service Games Held`: `5/6 (83.3%)` vs `4/6 (66.7%)` + `Low sample` if `< 3` completed non-TB service games.
  - `Return Games Broken`: `2/6 (33.3%)` vs `1/6 (16.7%)` + `Low sample` if `< 3` completed non-TB return games.
  - `Aces`: `4 (10.0%)` vs `2 (5.3%)` *(rate denominator = classified serve points)*.
  - `Double Faults`: **Rendered ONLY if `playerDoubleFaults + opponentDoubleFaults > 0`** (with footnote: *"Current live scoring groups double faults under Unforced Errors; shown here only for legacy records."*).
  - `Points Dominance Ratio` (below table as summary line): `1.19` (or `—` if `< 30` pts or `0` serve pts lost).
  - Table footnote: `"Service and return games exclude tiebreaks (serve rotates every 2 points)."`

### 2.3 Point Outcomes, Shot-Type Breakdown & Set-by-Set Comparison
1. **Point Outcomes Table (`Metric | {playerName} | {opponentName}`):**
   - Explicit subtitle: `"Rates based on {N_classified}/{N_total} classified points"`.
   - Rows: `Aces`, `Winners`, `Forced Errors Drawn`, `Forced Errors Conceded`, `Unforced Errors`, `Unclassified Points` (only if `> 0`), `Winner-to-UE Ratio` (`—` if `UE === 0`), `Net Aggression Margin`.
2. **Winner-Only `shotType` Breakdown (`aria-labelledby="detail-shots"`):**
   - **Mandatory Caveat Line:** `"Shot type is captured on Winners only. Aces, forced errors, and unforced errors do not record shot type."`
   - Coverage subline if `N_winners,tagged < PlayerWinners`: `"Based on {N_tagged}/{PlayerWinners} tagged winners."`
   - Flat horizontal proportion list (`.ce-bar-track` + `.ce-bar-fill`, `height: 8px`, zero gradients/glows): e.g. `Forehand · 6 (50.0%)`, `Backhand · 3 (25.0%)`, `Forehand Volley · 2 (16.7%)`, `Untagged` (shown separately as count when `> 0`).
   - Empty state if `0` winners/tagged winners: `"No tagged winners recorded in this match."`
3. **Set-by-Set Comparison Table (`aria-labelledby="detail-sets"`):**
   - Columns: `Set`, `Score`, `Points Won`, `Serve Pts`, `Return Pts`, `Hold / Break`, `Winners / UE`.
   - Attaches `Low sample` on any set with `< 15` points.

### 2.4 Pressure Opportunities (`aria-labelledby="detail-pressure"`)
- Flat table (`Situation | Converted / Saved | Rate | Sample`):
  - `Break Points Saved` (`k/n`, `%`, `95% CI`)
  - `Break Points Converted` (`k/n`, `%`, `95% CI`)
  - `Set Points (For / Against)` (`k/n`, `%`)
  - `Match Points (For / Against)` (`k/n`, `%`)
  - `No-Ad Deciding Points` (`k/n`, `%` — shown when `scoringFormat === 'no-ad'` or count `> 0`)
  - `Tiebreaks` (`Tiebreaks W–L` + `Tiebreak Points Won %`)
  - Every proportion with denominator `< 4` pressure opportunities displays raw `k/n` + `.ce-badge-warning` `"Low sample"` (omit percentage verdict).
- **High-Leverage vs. Neutral Split:**
  - Flat 3-column strip: `High-Leverage Points` (`k/n`, `%`, `95% CI`) | `Neutral Points` (`k/n`, `%`, `95% CI`) | `Clutch Delta` (`+X.X pp` **ONLY when `|H| >= 10` AND `|L| >= 10`**; otherwise `"Needs ≥10 high-leverage & ≥10 neutral pts"`).

### 2.5 Momentum & Streaks (`aria-labelledby="detail-momentum"`)
1. **Accessible Cumulative Point-Differential SVG Chart:**
   - Plots `(cumulative Player pts − Opponent pts)` across chronological points `1..N`.
   - Zero baseline horizontal rule + vertical dashed **Set boundary markers** (`Set 1`, `Set 2`, `Set 3`).
   - Clean `2px` polyline (`--ce-accent`) + subtle point markers; zero gradient area fills or glow filters.
   - Paired **Accessible Set-by-Set Momentum Summary Table** directly below (`Set | Start Diff | End Diff | Peak Lead | Max Deficit | Points`), providing full keyboard and screen-reader parity.
   - If `N_total < 2`: replace chart with flat row `"Momentum chart requires at least 2 logged points."`
2. **Streaks & Situational Momentum Grid (flat `.ce-stat-strip`):**
   - `Max Point Win Streak` / `Max Point Loss Streak`
   - `Max Game Win Streak` / `Max Game Loss Streak`
   - `Lead Conversion %` (`k/n` — `Low sample` if `< 3` eligible games)
   - `Comeback Hold %` (`k/n` — `Low sample` if `< 3` eligible games)
   - `Post-Break Consolidation %` (`k/n` — `Low sample` if `< 3` eligible games)

### 2.6 Chronological Play-by-Play Timeline + Independent Flags & Verbatim Notes
1. **Play-by-Play Timeline (`aria-labelledby="detail-timeline"`):**
   - **Filter Bar (`.ce-segmented`, `44px` buttons):** `All ({N})` | `Flagged ({F})` | `Pressure ({P})`, plus optional `Set` filter if `sets.length > 1`.
   - **Flat Rows (`.ce-timeline-list`):** Ordered `(setNumber, gameNumber, pointNumber)`:
     - Pre-point score context (`S1 · G4 · 30–40`), server label (`Serving: {name}`), point winner, classification + winner `shotType`, pressure tags (`Break Point`, `Set Point`, `Match Point`, `No-Ad`), independent flag badges, and verbatim point note.
     - Progressive paging for long matches: render first `50` points + `"Show 50 more ({remaining} remaining)"` `.ce-secondary` button (`min-h-11`).
2. **Independent Flags Summary (`aria-labelledby="detail-flags"`):**
   - Counts each flag independently from parsed `DBPoint.flags` (fixing the legacy `FlaggedPointsSummary.tsx` bug—never merge `SYSTEM_DETECTED` into `CRITICAL`, never equate `isCritical === 1` with `CRITICAL`).
   - 4 flat rows: `Critical`, `Important`, `Worth Reviewing`, `System Detected` — each showing `won / total` (`%` rendered **only when `total >= 4`**).
3. **Verbatim Notes & Tag Frequency (`aria-labelledby="detail-notes"`):**
   - Quick-tag frequency pills when `QUICK_TAGS` appear in notes (e.g., `#ForehandMiss · 4`).
   - Unified chronological list combining `DBNote` (`MATCH`, `GAME`) and `DBPoint.note` (`POINT`), each clearly badged with provenance (`Match note`, `Game note · Set 2, G4`, `Point note · Set 2, G4 · 30–40`) and verbatim escaped text. Zero sentiment/emotion labels.

---

## 3. Edge States Matrix

| State | Trigger | UI Behavior & Copy | Actions |
| --- | --- | --- | --- |
| **Empty DB** | `0` matches in `db.matches` | Show `.ce-home-start` empty panel inside `/data`: `"No matches recorded yet"`, `"Matches you score in GameTime stay on this device and appear here automatically."` Hide tabs/filters to avoid empty chrome. | Primary `.ce-primary.ce-action`: `"Start a match"` → `/gametime` |
| **Incomplete-Only DB** | `>= 1` match, `0` decided `COMPLETED` matches | Show Resumable banner if `IN_PROGRESS`/`SUSPENDED` exists. Overview Match Record shows `0–0` (`Win %: —`) + factual status count + `"Finish a match in GameTime to build your W–L record."` Point stats still render if `>= 1` point exists; Trends shows minimum-window notice. | `"Resume in GameTime"` → `/gametime` |
| **Low-Sample / 0-Pt Match** | `0 < N < 15` pts, `< 3` games, or `0` pts | History row shows `Low sample` or `0 pts logged`. Detail page shows `k/n` + `Low sample` badge; suppresses Clutch Delta (`<10` H/L); `0`-pt forfeits show clean empty notices in Momentum Chart & Play-by-Play. | `"View match"` / `"Resume"` |
| **Filter Empty State** | Matches exist, `0` match active filters | Flat `.ce-empty-row`: `"No matches match the current filters."` | `.ce-secondary`: `"Clear filters"` |
| **Invalid / Missing `matchId`** | Non-existent ID, deleted DB, or invalid param at `/data/[matchId]` | Render `UnavailableView`-style boundary (`"Match not found on this device"`, `"This match is not in this browser's local storage or may have been deleted."`). Never expose raw DB error/ID stack. | `"Back to My Tennis"` → `/data`, `"Open GameTime"` → `/gametime` |
| **Corrupted / Orphaned Rows** | `orphanedRecords > 0` or `undecidedCompleted` | Salvage valid rows per contract replay; show top `.ce-panel-raised` integrity notice (`"Some incomplete or orphaned records were skipped."`). | — |
| **IndexedDB Error** | Dexie query throws/rejects | `role="alert"` panel: `"Local match data could not be loaded from this browser. Private browsing or cleared storage may block IndexedDB."` | `.ce-secondary`: `"Try again"` (re-runs query) |
| **Loading** | Initial Dexie hydration | Inline `role="status"` row with `Loader2` (`animate-spin motion-reduce:animate-none`) + `"Loading local match data…"`. | — |

---

## 4. Recommended Semantic `.ce-*` Classes for `src/app/globals.css`

All additions use existing `--ce-*` tokens so dark mode and `[data-theme="light"]` / `@media (prefers-color-scheme: light)` work automatically with `>= 4.5:1` text contrast, `>= 3:1` control contrast, and `>= 44px` touch targets:

- **Tabs & Segmented Controls:**
  - `.ce-tabs` (`display: flex; gap: 4px; border-bottom: 1px solid var(--ce-border); overflow-x: auto;`)
  - `.ce-tab` (`min-height: 44px; padding: 8px 14px; font-size: .875rem; font-weight: 600; color: var(--ce-text-muted); border-bottom: 2px solid transparent; white-space: nowrap;`)
  - `.ce-tab[aria-selected="true"]` (`color: var(--ce-accent); border-bottom-color: var(--ce-accent);`)
  - `.ce-segmented` (`display: inline-flex; flex-wrap: wrap; gap: 6px;`)
  - `.ce-segmented-btn` (`min-height: 44px; padding: 8px 12px; border: 1px solid var(--ce-control-border); border-radius: 6px; background: var(--ce-surface); color: var(--ce-text-muted); font-size: .8125rem; font-weight: 600;`)
  - `.ce-segmented-btn[aria-pressed="true"]` (`background: var(--ce-surface-raised); border-color: var(--ce-focus); color: var(--ce-text);`)
- **Flat Stat Strips & Tables:**
  - `.ce-stat-strip` (`display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); border-block: 1px solid var(--ce-border);`)
  - `.ce-stat-cell` (`padding: 14px 12px; font-variant-numeric: tabular-nums lining-nums;`) with hairline `border-top` / `border-left` dividers (`var(--ce-border)`), zero box shadows.
  - `.ce-stat-label` (`font-size: .75rem; font-weight: 600; color: var(--ce-text-muted);`)
  - `.ce-stat-value` (`margin-top: 4px; font-size: clamp(1.375rem, 2.8vw, 1.75rem); font-weight: 650; letter-spacing: -.03em; color: var(--ce-text);`)
  - `.ce-stat-meta` (`margin-top: 2px; font-size: .75rem; color: var(--ce-text-muted);`)
  - `.ce-table-wrap` (`overflow-x: auto; border-block: 1px solid var(--ce-border);`)
  - `.ce-data-table` (`width: 100%; border-collapse: collapse; font-size: .875rem; font-variant-numeric: tabular-nums lining-nums;`) — `th` uses `var(--ce-surface-raised)` + `var(--ce-text-muted)` `0.75rem` weight `600`; `tbody tr + tr` uses `border-top: 1px solid var(--ce-border)`; cells `min-height: 44px; padding: 10px 12px;`.
- **Semantic Status & Sample Badges (never color-alone, always contains text):**
  - `.ce-badge` (`display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 6px; border: 1px solid var(--ce-border); font-size: .75rem; font-weight: 600; line-height: 1.4; white-space: nowrap;`)
  - `.ce-badge-success` (`color: var(--ce-success); border-color: color-mix(in srgb, var(--ce-success) 45%, var(--ce-border)); background: color-mix(in srgb, var(--ce-success) 10%, var(--ce-surface));`)
  - `.ce-badge-warning` (`color: var(--ce-warning); border-color: color-mix(in srgb, var(--ce-warning) 45%, var(--ce-border)); background: color-mix(in srgb, var(--ce-warning) 10%, var(--ce-surface));`)
  - `.ce-badge-danger` (`color: var(--ce-danger); border-color: color-mix(in srgb, var(--ce-danger) 45%, var(--ce-border)); background: color-mix(in srgb, var(--ce-danger) 10%, var(--ce-surface));`)
  - `.ce-badge-accent` (`color: var(--ce-accent); border-color: color-mix(in srgb, var(--ce-accent) 45%, var(--ce-border)); background: color-mix(in srgb, var(--ce-accent) 10%, var(--ce-surface));`)
  - `.ce-badge-muted` (`color: var(--ce-text-muted); border-color: var(--ce-border); background: var(--ce-surface-raised);`)
- **Bars, Charts & Timeline:**
  - `.ce-bar-track` (`height: 8px; border-radius: 4px; background: var(--ce-surface-raised); overflow: hidden;`)
  - `.ce-bar-fill` (`height: 100%; background: var(--ce-accent);`)
  - `.ce-chart-frame` (`padding: 12px; border: 1px solid var(--ce-border); border-radius: 8px; background: var(--ce-surface);`)
  - `.ce-timeline-list` (`border-block: 1px solid var(--ce-border);`) + `.ce-timeline-row` (`padding: 12px 0; border-top: 1px solid var(--ce-border);`)
  - `.ce-filter-bar` (`display: grid; gap: 12px; padding-block: 14px; border-block: 1px solid var(--ce-border);`)

---

## 5. Pre-Implementation Accessibility & Review Checklist

- [ ] **Touch Targets:** Every tab, filter chip, `<select>`, match row link, timeline filter, `"Show 50 more"`, and `"Try again"` is `>= 44px` tall.
- [ ] **Contrast & Themes:** Verify dark (`--ce-canvas: #101512`) and light (`[data-theme="light"]`, `--ce-canvas: #f7f9f6`) at `375px`, `390px`, `768px`, `1024px`, `1440px` with zero horizontal page scroll.
- [ ] **Non-Color Indicators:** All status badges, chart baselines, and box-score winners include explicit text labels/icons (`Won`, `Lost`, `Low sample`, `Partial log`).
- [ ] **Keyboard & Screen Reader Parity:** Trajectory and Momentum SVG charts have `aria-label` summaries, keyboard-focusable points or summary tables, and `aria-live="polite"` status updates on chart point selection/tab switch.
- [ ] **Reduced Motion:** `Loader2` uses `motion-reduce:animate-none`; no decorative transitions.
