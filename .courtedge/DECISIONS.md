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

### ADR-006 — Native Codex organization and shared handoffs

- **Date:** 2026-11-27
- **Decision:** Preserve the Antigravity definitions and use project-scoped Codex TOML files for the same nine roles. Root `AGENTS.md` supplies Codex orchestration and restrictions. Both clients share this decision log, project status, [handoffs](HANDOFF.md), [checkpoints](checkpoints/README.md), and the [audit archive](audits/README.md).
- **Model defaults:** GPT-6.2 Astra at high effort for architecture, scoring, security, and product strategy, where mistakes are expensive. GPT-6.2 Sol at medium effort for UI/UX, Frontend, Analytics, and QA. DevOps uses Sol at low effort for routine tooling work. The coordinator escalates difficult work through a deeper independent review or a supported higher-effort task configuration. Named-agent file settings take precedence over spawn defaults.
- **Concurrency:** At most three simultaneous specialist threads when the host allows it. Keep one writer per file and run independent reviews in parallel after their inputs are stable. Host availability, permissions, and model access govern each session.
- **Scope:** This decision preserves ADR-001 and does not authorize any product development or other workspace changes outside the migration.

### ADR-008 — Native GitHub Copilot agent migration

- **Date:** 2026-11-27
- **Decision:** Add project-native GitHub Copilot custom agent definitions under `.github/agents/` and persistent repository instructions under `.github/copilot-instructions.md`. The names and responsibilities mirror the existing nine-role organization.
- **Compatibility:** Preserve `.agents/`, `.codex/`, root `AGENTS.md`, shared handoffs, and all existing work. GitHub Copilot model availability and exact model identifiers are host-selected; role instructions assign stronger reasoning to architecture/scoring/security/product strategy, balanced implementation capacity to UX/frontend/analytics, and fast capacity to routine QA/devops. The host's actual limit and usage budget override the planned three-specialist concurrency ceiling.
- **Delegation:** Project custom agents may be selected as native specialists. The coordinator may batch disjoint tasks and use the supported task/subagent runtime for execution, with one writer per file and serialized dependencies. Custom-agent support varies by Copilot surface and may not expose every Codex/Antigravity tool or workspace operation.
- **Scope:** This migration does not authorize application code, dependency changes, commits, pushes, outreach, or public release.

### ADR-009 — Foundational stabilization result

- **Date:** 2026-11-27
- **Decision:** Complete the existing foundational stabilization track without starting the next major product phase.
- **Persistence:** `DBMatch` may carry optional `winner` and `completionReason` fields for natural, forfeit, and cancellation outcomes. Historical rows remain readable without these fields. Historical undo is point-specific and legacy points without snapshots are not undoable.
- **Scoring:** Full-set deciding formats remain ordinary sets; 10-point deciding-set format creates a match-tiebreak decision. Set-tiebreak state is persisted on `DBSet`; manual server changes preserve tiebreak opener metadata.
- **Tooling:** Next.js and matching ESLint configuration use 16.4.6. The Windows webpack build remains the production verification command.
- **Review:** Keep independent QA, Security, and Tech Lead gates for future scoring, authentication, junior consent, sharing, and persistence work.

### ADR-010 — Cybersecurity hardening, HTTP security headers & permanent governance

- **Date:** 2026-11-27
- **Decision:** Establish permanent security governance in `.courtedge/SECURITY_POLICY.md` and `.courtedge/SECURITY_FINDINGS.md`, configure baseline HTTP security headers + CSP in `next.config.ts` (`poweredByHeader: false`, `Permissions-Policy: camera=()` enforcing ADR-001, HSTS in production), add `.env.example` secret hygiene, and automate local security checks via `npm.cmd run security:check`.
- **Known CSP Trade-off:** `next.config.ts` uses `'unsafe-inline'` in `script-src`/`style-src` so statically generated offline-first pages hydrate cleanly without forcing dynamic SSR per request. Moving to nonce-based strict CSP (`src/proxy.ts`) is recorded as a pre-production requirement in `SECURITY_FINDINGS.md` (`SEC-007`).
- **Containment Boundary:** Prototype sharing, live co-scoring/spectator routes, `/claim-match`, `/dashboard/match`, `/parent-approval`, and `/api/share/teaser` remain disabled until authenticated server infrastructure, RBAC/DAL, and verifiable parental consent are authorized and built.

### ADR-007 — Player-centered strategy and trustworthy local records

- **Decision:** The Founder approved a player-owned match and practice history with parents, coaches, and academies as supporting users and potential customers.
- **Persistence:** Keep scoring local. Update point, game, set and match state transactionally where scoring changes cross records. Store the chosen tiebreak target and undo metadata on new records while continuing to read historical records.
- **Product boundary:** Communicate local storage and actual availability. Prototype live sharing, claims and email delivery remain unavailable until they can support the intended authorization and data handling.

## Known Codebase Findings & Pitfalls (Do Not Re-Diagnose)

> Historical baseline recorded 2026-11-27 (read-only audit). Later milestones and the current [PROJECT_STATUS](PROJECT_STATUS.md) supersede outdated implementation/state observations below:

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

### ADR-011 — Read-only My Tennis analytics

- **Date:** 2026-11-28
- **Decision:** My Tennis reads the current local Dexie schema in read-only snapshots and computes metrics in TypeScript. Analytics receives bounded projections without undo payloads. Keep GameTime and database write ownership separate.
- **Identity:** Group by normalized recorded player label and default to one cohort. Local groups are descriptive. Only a matching age-eligible local profile can display an unredacted player name. Opponent names use redacted labels.
- **Measurement:** Published outcomes and logged points have separate denominators, and trend comparisons use eligible completed matches with recorded points. See the [measurement contract](analytics-measurement-contract.md) and [checkpoint](checkpoints/phase-2-my-tennis.md).
- **Boundary:** Phase 2 has no remote data path, analytics persistence layer, or scoring schema migration.

### ADR-012 — Shared procedures with client-specific adapters

- **Date:** 2026-11-28
- **Decision:** Keep specialist ownership, task routing, and durable progress in `.courtedge/TEAM.md`, `WORKFLOW.md`, `HANDOFF.md`, and assignment checkpoints. Use standard `.agents/skills/` manifests for reusable on-demand procedures supported by Antigravity, Codex, and Copilot. Keep client-specific agent profiles and rule formats in their documented locations.
- **Persistence:** Existing checkpoints remain the cross-environment source of truth. Do not add a separate task database that duplicates them.
- **Enforcement:** Instructions and skills are guidance, not hard controls. Host-specific hooks, worktrees, model settings, and permissions must be tested in each intended client; do not claim a repository setting enforces a rule unless the host proves it.
- **Boundary:** No Phase 3, cloud/paid services, production infrastructure, public deployment, push, or computer vision is authorized by this decision.
