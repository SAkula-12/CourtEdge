# CourtEdge Institutional Memory & Decision Log (ADRs)

> Persistent record of architectural, product, security, and tooling decisions.
> **Read this file before designing new epics or refactoring existing subsystems.**
> **Update this file immediately after architectural changes, security fixes, or major milestones.**

---

## Strategic & Product Decisions

### ADR-001 — Computer Vision Indefinitely Locked [LOCKED]
- **Date:** 2026-11-27
- **Decision:** Computer vision (ball/player tracking, camera stroke analysis, pose estimation, video model training, CV libraries) is **indefinitely locked** until the founder explicitly authorizes it post-funding and post-engineering-hire.
- **Implication for All Agents:** Treat CV strictly as a distant future opportunity. NEVER create CV subagents, allocate work to CV, install CV/ML-vision packages, or assume camera hardware in product flows.

### ADR-002 — Standalone Commercial Differentiation Without Computer Vision
- **Date:** 2026-11-27
- **Decision:** CourtEdge competes and wins as a standalone, zero-hardware tennis development & match-intelligence platform.
- **Core Value Pillars:**
  1. Sub-2-second one-handed courtside match + tactical/pressure/note logging (`Gametime`).
  2. Deep client-side tactical, momentum, serve/shot, and pressure conversion analytics (`My Tennis` — Phase 2).
  3. Personalized non-CV improvement loops linking match weaknesses/goals to structured drills & challenges (`Learn` — Phase 3 + AI Coach).
  4. Real-time parent/coach/spectator collaboration (`live-score`, `live-view`) and junior privacy/safety (`ParentConsent`).

---

## Architecture & Engineering Decisions

### ADR-003 — Local-First Persistence & Same-Browser Sync
- **Date:** Pre-team (verified 2026-11-27)
- **Decision:** Keep core scoring and analytics 100% offline-capable using Dexie v4 (`courtedge-db` schema v2 in `src/lib/db.ts`), Zustand (`matchStore.ts` + `profileStore.ts` persisted to `localStorage`), and `BroadcastChannel` (`useLiveMatch.ts`).
- **Known Constraint:** `BroadcastChannel` syncs only across tabs in the same browser on one device. True cross-device coach/parent live scoring requires a backend sync layer (future milestone — not yet built).

### ADR-004 — Windows Tooling & Webpack Production Build Standard
- **Date:** 2026-11-27
- **Decision:** Standardize verification commands for this Windows/Node v26.13.1 environment:
  - Always invoke `npm.cmd` (PowerShell blocks `npm.ps1`) and separate commands with `;` (not `&&`).
  - Use `npx next build --webpack` for production build verification because `next build` (Turbopack) hits `TurbopackInternalError` on `globals.css` PostCSS processing; `npm.cmd run dev` (Turbopack dev) works normally.
  - Read `node_modules/next/dist/docs/` before modifying Next.js APIs or configuration; never remove `AGENTS.md`'s Next.js block.

### ADR-005 — Multi-Agent Org, Complexity Tiering & Model Allocation
- **Date:** 2026-11-27
- **Decision:** Operate a 9-agent persistent organization under `.agents/agents/` + `.agents/rules/` using 4 complexity tiers (`Tier 0 Direct` through `Tier 3 Full Cross-Functional Epic`) and model-tier optimization (`pro` for high-stakes architecture/scoring/security/product strategy; `inherit` for UI/UX, Frontend, Data Analytics; `flash` for routine QA/DevOps checks & `browser`).
- **Empirical Verification:** Verified in this environment that `Model: "pro"` resolves to `gemini-4-hydrogen-tiered-xhigh`, `Model: "flash"` resolves to `gemini-4-hydrogen-tiered-high`, and `Model: "flash_lite"` resolves to `gemini-3.5-flash-lite`.

---

## Known Codebase Findings & Pitfalls (Do Not Re-Diagnose)

> Baseline recorded 2026-11-27 (read-only audit; none modified yet during team setup):

1. **Verification Baseline:** `npx tsc --noEmit` = **0 errors**; `npm.cmd run lint` = **35 errors, 15 warnings** (`react-hooks/set-state-in-effect`, `react-hooks/static-components`, `@typescript-eslint/no-explicit-any`, `react/no-unescaped-entities`); `npx next build --webpack` = **PASS** (11 routes).
2. **Minor Consent & Privacy Gap (`src/app/parent-approval/page.tsx`):** All 4 `ParentPermissions` (`recruitingDiscoverability`, `locationProcessing`, `matchDataSharing`, `publicNameDisplay`) initialize to `true` and consent is stored strictly in unverified client `localStorage` (`profileStore.ts`) with no parent verification/PIN token. Must be hardened before cloud/recruiting rollout.
3. **Teaser Email API Prototype (`src/app/api/share/teaser/route.ts`):** Uses a volatile in-memory `Set<string>()` (`mockEmailLogDb`), minimal `@` validation, no rate limiting, and logs plain-text emails to console (PII leak). Must be replaced before production launch.
4. **Known Functional Bugs / Incomplete Surfaces:**
   - `src/app/page.tsx` home action buttons ("Start Lesson", "Play Challenge", "View Recap") and `src/components/AIAssistantButton.tsx` are non-interactive placeholders.
   - `src/app/data/page.tsx` (Phase 2) and `src/app/learn/page.tsx` (Phase 3) are placeholders; `src/app/PHASE_1B_SPEC.md` is currently empty (0 bytes).
   - `OnboardingWizard.tsx`: `canProceed` `useCallback` is missing dependencies (`location`, `isMinor`, `parentEmail`).
   - `PlayByPlayTimeline.tsx`: point sorting uses `pointNumber` alone and can interleave across games.
   - Styling drift: Gametime/Nav use `emerald-*`, while Home / `AIAssistantButton` / `parent-approval` mix `blue-*`, `indigo-*`, and `violet-*`.
5. **High-Risk Complexity Hotspots:** `src/stores/matchStore.ts` (1,528 lines) and `src/components/gametime/ScoringInterface.tsx` (1,512 lines) are strong refactoring/modularization candidates once automated unit tests (e.g., Vitest) cover scoring invariants.
