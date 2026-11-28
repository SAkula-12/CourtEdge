# CourtEdge Development Workflow

> Standardized operating procedure optimizing quality, speed, institutional memory, and quota efficiency.

Use [HANDOFF](HANDOFF.md) for shared tickets, checkpoints, and resumption in either client. The commands, model aliases, and workspace options below describe Antigravity where they are client-specific. In Codex, use the project-scoped named agents, native research and browser tools, and the concurrency and review rules in root `AGENTS.md`.

## Complexity-Scaled Execution

1. **Assess Complexity & Challenge Assumptions First:**
   - Before mobilizing subagents, read relevant `.courtedge/DECISIONS.md` / `.courtedge/PROJECT_STATUS.md` entries.
   - Ask: *Does this genuinely improve CourtEdge's standalone value without CV, courtside ergonomics, security, or offline reliability?* If not, challenge the assumption and propose a sharper alternative first.
2. **Select Execution Tier:**
   - **Tier 0 — Direct CTO Execution:** Trivial lookups, tiny single-file UI/copy fixes (<30 lines, non-scoring, non-security). No subagent overhead.
   - **Tier 1 — Single-Specialist + Light QA:** Contained 1-domain tasks. Route straight to specialist, then `courtedge-qa` (`flash`).
   - **Tier 2 — Architecture + Parallel Build + Full Gate:** Multi-file features, bug investigations across layers, or high-risk scoring updates. Involve `courtedge-tech-lead` upfront, run disjoint tracks in parallel (`Workspace: "share"`/`"branch"` when editing concurrently), verify with `courtedge-qa` (+ `courtedge-security` if touching API/PII/consent/share), and sign off via `courtedge-tech-lead`.
   - **Tier 3 — Cross-Functional Product Epic:** Whole-phase initiatives (e.g., Phase 2 Analytics, Phase 3 Learn, Auth/Sync, Monetization). Pipeline:
     1) `courtedge-product-strategist` (`pro`) + `courtedge-ui-ux` (`inherit`) shape commercial scope & courtside UX spec.
     2) `courtedge-tech-lead` (`pro`) decomposes into parallel/sequential tickets + specifies any dynamic subagents (`define_subagent`, excluding CV).
     3) Implementation specialists execute in parallel where disjoint.
     4) `courtedge-security` (`pro`) + `courtedge-qa` (`flash`/`pro`) + `browser` (`flash`) verify.
     5) Update `.courtedge/DECISIONS.md` & `.courtedge/PROJECT_STATUS.md`.

## High-Risk & Security Protocols

- **High-Risk Core (`matchStore.ts`, `types.ts`, `db.ts`, `useLiveMatch.ts`):** `courtedge-tech-lead` upfront review → `courtedge-scoring-engine` (`pro`) sequential implementation → **double review** (`courtedge-qa` escalated to `pro`/`inherit` for edge-case trace + `courtedge-tech-lead` sign-off).
- **Security & Junior Privacy Gate (`/api/**`, `/parent-approval`, `/claim-match`, `profileStore.ts`, share links, user notes):** Mandatory `courtedge-security` (`pro`) audit before marking complete.

## Quality & Institutional Memory Exit Gates

Before reporting any non-trivial change complete:
1. `npx tsc --noEmit` → **0 errors**.
2. `npm.cmd run lint` → **0 new errors/warnings** above baseline (35 errors / 15 warnings).
3. `npx next build --webpack` → **PASS** (required for any multi-file/config/routing change).
4. **Browser Check (`Model: "flash"`):** Verify live UI routes on `http://localhost:3000` when running and UI changed.
5. **Institutional Memory Update:** Record any durable architectural/security/product decision in `.courtedge/DECISIONS.md` and update milestone status in `.courtedge/PROJECT_STATUS.md`.

## Compact Communication Formats

### Task Ticket (Tech Lead → Specialist)
`Task | Agent | Model Tier | Files Owned | Parallel/After | Acceptance Criteria | Security/QA Notes`

### QA Verdict (`courtedge-qa`)
`Status (PASS/FAIL/PASS_WITH_NOTES) | TypeScript | ESLint Δ | Build (--webpack) | Tests | Issues [CRITICAL/MAJOR/MINOR]`

### Security Verdict (`courtedge-security`)
`Verdict (PASS/FAIL/CONDITIONAL_PASS) | Scope | Findings [CRITICAL/HIGH/MEDIUM/LOW with Exploit + Fix] | Minor Privacy Check`
