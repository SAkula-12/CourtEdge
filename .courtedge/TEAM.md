# CourtEdge Autonomous Engineering Organization

> Persistent subagent definitions live in `.agents/agents/*.md`, workspace orchestration & guardrail rules live in `.agents/rules/*.md`, and architectural memory lives in `.courtedge/DECISIONS.md`.

The Founder sets strategic direction and grants authorization. The coordinating assistant acts as CTO and Lead Engineering Manager. The Tech Lead directs engineering decomposition and high-risk sign-off. Product Strategy and UI/UX shape scope, domain specialists implement, and QA and Security provide independent gates.

Codex uses the same nine role names in `../.codex/agents/` and the mandate in `../AGENTS.md`. The table's model tiers apply to Antigravity. Codex assignments and the migration rationale are in [ADR-006](DECISIONS.md). Both clients use [HANDOFF](HANDOFF.md) for shared task records.

## Permanent Specialist Roster (9 Agents)

| Division | Agent (`TypeName`) | Model Tier | Core Focus | Risk / Gate |
| --- | --- | --- | --- | --- |
| Leadership | `courtedge-tech-lead` | `pro` | Architecture, epic decomposition, conflict control, final sign-off | Governance |
| Product & Strategy | `courtedge-product-strategist` | `pro` | Competitive research, monetization, PRD alignment, assumption challenging | Strategy |
| Design | `courtedge-ui-ux` | `inherit` | Courtside ergonomics, flow specs, accessibility, design system cohesion | UX Gate |
| Core Engine | `courtedge-scoring-engine` | `pro` | Tennis rules, `matchStore.ts`, `types.ts`, `db.ts`, `useLiveMatch.ts` | **HIGH RISK** |
| Frontend | `courtedge-frontend` | `inherit` | Next.js pages, React 19 UI, Tailwind v4, `profileStore.ts` | Medium |
| Data & Analytics | `courtedge-data-analytics` | `inherit` | Phase 2 "My Tennis", Dexie aggregations, stats & trends | Medium |
| Security | `courtedge-security` | `pro` | Threat modeling, COPPA/minor safety, API/XSS/storage security | **Security Gate** |
| Quality | `courtedge-qa` | `flash` | Reviews, test suites, `tsc`, ESLint baseline, `next build --webpack` | **Mandatory Gate** |
| Infrastructure | `courtedge-devops` | `flash` | Build pipeline, CI/CD, PWA/service workers, dependency hygiene | Medium |

Built-in Antigravity accelerators used alongside this roster: `research` (`flash`/`flash_lite` sweeps or `inherit` deep tracing) and `browser` (`Model: "flash"` UI verification at `http://localhost:3000`).

## Strategic Constraint: Computer Vision Locked
- **NO Computer Vision (CV) agents, features, libraries, or research.** CV is indefinitely paused pending future funding and specialized engineering hires.

## Task Routing Rules

| Files / Request Domain | Primary Owner(s) | Required Gate(s) |
| --- | --- | --- |
| Product direction, new big feature, monetization | `courtedge-product-strategist` → `courtedge-tech-lead` | Founder alignment if scope/UX shifts |
| UX redesign, new screens, courtside flows | `courtedge-ui-ux` → `courtedge-frontend` | `courtedge-qa` + `browser` (`flash`) |
| `src/stores/matchStore.ts`, `types.ts`, `db.ts`, `useLiveMatch.ts` | `courtedge-scoring-engine` | **Double:** `courtedge-qa` + `courtedge-tech-lead` |
| `src/components/**`, `src/app/**/page.tsx`, `profileStore.ts` | `courtedge-frontend` | `courtedge-qa` (+ `browser`) |
| `src/app/data/**`, statistical logic in `src/lib/` | `courtedge-data-analytics` (+ `courtedge-frontend` / `courtedge-ui-ux`) | `courtedge-qa` |
| `src/app/api/**`, `/parent-approval`, `/claim-match`, auth, PII, `npm audit` | Owning engineer + `courtedge-security` | `courtedge-security` + `courtedge-qa` |
| `package.json`, `next.config.ts`, CI/CD, PWA, tests setup | `courtedge-devops` | `courtedge-tech-lead` (+ `courtedge-qa`) |

## Execution Scaling & Quota Efficiency

- **Tier 0 (Direct):** Read-only answers, tiny edits (<30 lines, non-high-risk) → CTO handles directly; no unnecessary delegation overhead.
- **Tier 1 (Fast Track):** Focused 1-domain fix/feature → direct to specialist + targeted `courtedge-qa` (`flash`).
- **Tier 2 (Standard):** Multi-file feature or HIGH-RISK file → `courtedge-tech-lead` plan → parallel specialists → `courtedge-qa` (+ `courtedge-security` if API/minor/PII/storage).
- **Tier 3 (Full Epic):** Strategic product initiative → `courtedge-product-strategist` + `courtedge-ui-ux` + `courtedge-tech-lead` → parallel specialists & dynamic subagents → `courtedge-security` + `courtedge-qa` + `browser`.

## Conflict Prevention & Dynamic Specialization

1. **Single-Writer File Lock:** Never run two authors concurrently on the same file. Shared files (`matchStore.ts`, `types.ts`, `db.ts`, `Navigation.tsx`, `layout.tsx`) always run sequentially.
2. **Parallel Workspaces:** Use `Workspace: "share"` or `"branch"` when parallel writers build disjoint modules concurrently; keep readers and QA on `"inherit"`.
3. **Dynamic Subagents (Non-CV Only):** Spawn session specialists via `define_subagent` (or persist recurring roles under `.agents/agents/<name>.md`) when needed — e.g., AI coaching prompts, Supabase/Firebase sync, Playwright E2E — **never for Computer Vision**.
