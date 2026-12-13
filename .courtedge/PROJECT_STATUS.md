# CourtEdge Project Status

> Living document maintained by the CTO and Tech Lead. Updated after each engineering milestone.

## Project Overview
**CourtEdge** — AI-powered tennis match scoring & player development progressive web app.
Local-first, offline-capable, built with Next.js 16.4.6 + React 19 + TypeScript.
**Strategic Mode:** Standalone non-CV platform (Computer Vision indefinitely locked — see `DECISIONS.md` ADR-001).

## Current Phase: Post-Phase 1b

The [Phase 1B commercial account checkpoint](checkpoints/phase-1b-commercial.md) tracks accounts, storage, privacy, and Stripe sandbox billing. The four original commercial migrations, the invitation-purpose migration, `20261206000100_stripe_reconciliation_conflict`, and `20261206000200_stripe_empty_subscription_cleanup` are recorded as applied on the authorized Supabase development project. New hosted migrations require separate Founder authorization and verification.

The nine evaluation reports are preserved in the [audit archive](audits/README.md). The Founder approved the player-centered hybrid strategy and foundational engineering. See the [foundation checkpoint](checkpoints/foundational-engineering.md) for implementation and verification status. Customer research materials are prepared for future authorized outreach.

| Phase / Workstream | Status | Notes |
| --- | --- | --- |
| Phase 1: Gametime | ✅ Complete | Live match scoring engine with full tennis rules (`ScoringInterface.tsx`, `matchStore.ts`) |
| Phase 1b: Profile & Junior Safety UI | ✅ Complete | Player profile, onboarding wizard, city search, `/parent-approval` UI |
| Phase 2: My Tennis (Analytics) | ✅ Complete | Read-only local match history, individual analysis, trend comparisons, evidence-backed response metrics, and Phase 2 Pro interactive chart upgrades. See the [Phase 2 checkpoint](checkpoints/phase-2-my-tennis.md). |
| Phase 3: Learn & AI Coach | 🟨 In Progress | Deterministic, chart-linked AI Coach engine (`src/lib/ai/coachEngine.ts`), `CoachInsightCard.tsx` embedded in `PerformanceTrends` and `MatchDetail`, upgraded `/learn` Coach & Learn hub, and wired `AIAssistantButton.tsx` slide-over. |
| Home | Verified local interface | Start or resume GameTime and see recent records from this browser |
| Security & Minor Privacy Hardening | ✅ Local Hardened / 🔒 Cloud Blocked | Baseline HTTP headers/CSP, local privacy/deletion hardening, `SECURITY_POLICY.md`, `SECURITY_FINDINGS.md`, `npm.cmd run security:check`; cloud auth/VPC remain release blockers |
| Test Automation & CI/CD | ⚠️ Partial | CE-001 passed Ubuntu Node 24 with 38 Node tests and one Chromium smoke. EIS 2.1 adds two verification-tooling regressions and nine interactive Chromium tests locally. Required branch rules remain unverified. |
| Backend Cloud Sync | ⬜ Future | Needed for cross-device live scoring & account claim beyond `BroadcastChannel` |
| PWA Install & Service Worker | ✅ Local Ready | `src/app/manifest.ts`, `public/sw.js` (network-first navigation, cache-first `/_next/static/`, `/api/` excluded), `next.config.ts` `/sw.js` headers, Guest Mode (`src/lib/guest/guestSession.ts`), and local JSON match export/import (`src/lib/guest/matchBackup.ts`). |
| Computer Vision | 🔒 Locked | **Indefinitely paused** until founder unlocks post-funding & hiring |
| Precision Athletic interface | Revised | See the [professional interface checkpoint](checkpoints/professional-interface.md) for browser and specialist evidence |

## Stabilization and Phase 1B Recovery — 2026-12-06

The interrupted Antigravity work was recovered and preserved in the current worktree. The exact local Stage 3 analytics/trend/UI delta now has Tech Lead approval; the approved trend gate is 40 logged points and at least two matches per window, plus the significance/effect-size thresholds. Stage 3 overall remains conditional: account history sync is mounted at `/api/account/sync`, and minor-associated cloud data remains blocked by the unresolved HIGH guardian-consent/VPC finding; the live-scoring `SYNC_STATE` receiver remains absent. Stage 4 local migration code has Tech Lead approval and Security `CONDITIONAL_PASS`; focused independent QA passed the bounded migration review and 25/25 billing/database tests, but hosted application is blocked by a Supabase Management API HTTP 400 with unchanged hosted schema and ledger. Dependency advisories were remediated through two compatible lockfile updates; a clean `npm ci` and full/production audit reported zero vulnerabilities.

The latest complete local verification and focused follow-up evidence are recorded in the stabilization checkpoint. Migrations `20261206000100_stripe_reconciliation_conflict.sql` and `20261206000200_stripe_empty_subscription_cleanup.sql` are applied on `twmhqsmzpwdgdlazdolw`. With Founder authorization, `COURTEDGE_STRIPE_TEST_ENABLED=true` was enabled locally and end-to-end US Stripe sandbox acceptance (`acct_1UitavKEgGKOIjpz`) passed all 4 cases (Plus checkout/provisioning, Portal + Pro upgrade, end-of-period cancel + deletion cleanup, and out-of-order/conflict idempotency) with synthetic artifacts cleaned up.

## Technical Health Baseline

| Metric | Status | Details |
| --- | --- | --- |
| TypeScript (`npx tsc --noEmit`) | ✅ Pass | 0 type errors |
| ESLint (`npm.cmd run lint`) | ✅ Pass | 0 errors, 0 warnings |
| Build (`npx next build --webpack`) | ✅ Pass | Latest recovery webpack production build completed; see December 6 stabilization evidence |
| Build (`next build` Turbopack) | ❌ Fail | Fails on `globals.css` under Node v26/Windows |
| Dev Server (`npm.cmd run dev`) | ✅ Working | Runs at `http://localhost:3000` (outside sandbox) |

## CI Test Discovery Repair — 2026-11-28

- GitHub Actions failed because `node --test tests` attempted to resolve `tests` as a module path under Node.js 24 on Ubuntu.
- The initial repair explicitly named the three test modules then present. The current script names all five files:
  `node --test tests/analytics.test.mjs tests/organization.test.mjs tests/privacy.test.mjs tests/scoring.test.mjs tests/security.test.mjs`
- Explicit filenames avoid shell glob expansion differences between Windows and Linux.

## Hosted CI Verification — 2026-11-28

- GitHub Actions run: https://github.com/SAkula-12/CourtEdge/actions/runs/46111871220
- Corrected commit: `bde7081c1dc16b5748a5bb8aa79ac69b74e706bc`
- Hosted result: SUCCESS.
- Ubuntu verification passed checkout, Node.js 24 setup, source security scan, `npm ci`, ESLint, non-incremental TypeScript, all 17 tests, webpack build, production-bundle security scan, and dependency audit.
- Original failure: Node.js 24 on Ubuntu resolved `node --test tests` as a literal module/directory path instead of discovering the committed test modules.

## Engineering Intelligence System Upgrade — Final Local Verification — 2026-11-28

- Regression tests: `npm.cmd test` — **34 passed, 0 failed, 0 skipped**.
- ESLint: `npm.cmd run lint` — **PASS**, current baseline 0 errors and 0 warnings.
- TypeScript: `npx.cmd tsc --noEmit --incremental false` — **PASS**.
- Security scanner: `npm.cmd run security:check` — **PASS**, 179 source/config paths scanned, 0 violations. `tests/security.test.mjs` verifies that staged-only synthetic secret content and working-tree secret content are both detected.
- Diff: `git diff --check` — **PASS**.
- No production build or browser pass was repeated: no application, route, dependency, or visible UI behavior changed. The previous Phase 2 build and browser evidence remain applicable. Dependency manifests were unchanged, so dependency audit evidence was not invalidated.
- No push was made and no hosted workflow was triggered. Required GitHub branch checks, local Antigravity runtime/discovery, and GitHub Copilot extension/custom-agent discovery remain unverified.

## Engineering Intelligence System Upgrade — 2026-11-28

- Read-only platform capability audits used official Antigravity, Codex, and GitHub Copilot documentation and checked local tools. See [PLATFORM_CAPABILITIES](PLATFORM_CAPABILITIES.md); documented support, checked-in configuration, and runtime verification are kept distinct.
- The nine specialist roles remain, with clearer CTO/Tech Lead accountability, file ownership, scoring/security review gates, current lint facts, and platform-specific adapters.
- Added a shared knowledge index, portable task lifecycle and recovery guidance, and five standard `.agents/skills/` procedures for task lifecycle, scoring changes, security review, UI delivery, and verification.
- Reused the existing `.courtedge/checkpoints/` system; no parallel task database or untested lifecycle hooks were added. Host-specific permissions, hooks, and branch rules are not claimed as enforced without runtime evidence.
- Fixed the local security scanner to inspect both staged index blobs and working-tree bytes for tracked files, plus working-tree contents for untracked files. A synthetic regression case covers the staged-only secret gap. Git history, ignored files, binary objects, and unsupported secret formats remain outside scanner coverage.
- No application features, scoring rules, dependency manifests, Phase 2 files, or production infrastructure were changed. Phase 2 remains complete and awaits Founder review; Phase 3 and computer vision remain blocked.
- The independent Claude Opus security review remains pending; see the [handoff checkpoint](checkpoints/claude-opus-security-handoff.md). Existing security findings continue to block public release.

### EIS 2.0 continuation status

- Worktree helper containment is implemented and reviewed; Windows runtime create/list/isolation/removal passed. Path regression suite covers traversal, Windows forms, existing targets, directory junctions/symlinks, and dangling links.
- Installed Git pre-commit hook invoked on staged relevant files; scanner and 38-test regression gate passed.
- Final `npm.cmd run verify:full` passed after all code changes: 38 tests, lint, TypeScript, build, Playwright (1 route-render smoke), post-build scanner and zero-vulnerability audit.
- Founder operating guide: [FOUNDER_GUIDE](FOUNDER_GUIDE.md). Current cross-platform evidence and gaps: [PLATFORM_CAPABILITIES](PLATFORM_CAPABILITIES.md).
- The EIS 2.0 local baseline ran on Windows Node 26.13.1. The subsequent Ubuntu Node 24 failure and local repair are recorded below. Native Copilot/Codex/Antigravity profile discovery remains host-specific and partly unavailable.

### CE-001 hosted CI portability repair — 2026-11-28

- The [Ubuntu Node 24 job](https://github.com/SAkula-12/CourtEdge/actions/runs/46181151386/job/141090752580) at `13e7746` passed 37 of 38 tests. The positive containment assertion failed because a Windows-formatted fixture reached the native POSIX path resolver.
- The test now uses native `resolve()` and `join()` and retains all containment assertions. The [corrected Ubuntu Node 24 run](https://github.com/SAkula-12/CourtEdge/actions/runs/46182278337) passed all gates at commit `2a5b171`. See the [engineering checkpoint](checkpoints/engineering-intelligence-system-upgrade.md#ce-001-worktree-containment-test-portability--2026-11-28) for verification and reviews.
- The corrected Windows tree passed `npm.cmd run verify:full` with 38 of 38 Node tests, lint, types, both security scans, the webpack build, Chromium smoke, and the dependency audit. DevOps, QA, and Security completed their assigned gates. The Founder approved committing and pushing the reviewed CE-001 change for hosted verification.

### EIS 2.1 local verification

- The active CTO workflow demonstrated bounded remediation of an interrupted verification false pass and a Playwright initialization failure. The verification runner reports the failed gate and preserves a nonzero status.
- Windows passed 40 Node regressions and 10 Chromium cases, plus lint, types, webpack, both security scans, and the dependency audit. The existing hosted workflow discovers the expanded browser suite. See the [checkpoint](checkpoints/engineering-intelligence-system-upgrade.md#eis-21-initial-workstreams--2026-11-28) for review evidence and client limitations.

## Technical Debt & Backlog Summary
*(Detailed root-cause records live in `.courtedge/DECISIONS.md`)*
1. No cross-browser or Playwright test suite protecting `matchStore.ts`.
2. `ScoringInterface.tsx` and `matchStore.ts` remain large and are candidates for future decomposition.
3. Security hardening on `/parent-approval` server verification and `/api/share/teaser`.
4. Production PWA install/offline startup remain unconfigured; hosted CI passes, but required branch protection is unverified.
5. Design token unification (`emerald-*` vs `blue`/`indigo`/`violet` leftovers) & Home dashboard dead CTAs.

## End-of-Day Repository Finalization — 2026-11-28 (Historical Snapshot)

> This section records the pre-upgrade handoff. The Engineering Intelligence System section above contains the later authorized organization changes and their final local verification.

- The professional interface redesign, cross-environment organization, security hardening, browser evidence, and independent review records are saved locally.
- Local verification at finalization: TypeScript passes, ESLint passes with 0 warnings, 17/17 regression tests pass, the webpack production build passes, and the security scanner reports 0 violations.
- The UI redesign covers the existing shell, Home, GameTime setup/scoring, profile/onboarding, and unavailable routes. Scoring rules and persisted match state were preserved.
- Remaining limitations: no Playwright suite, no PWA/offline startup, no cross-device live-sharing backend, no real-device accessibility audit, and incomplete cross-tab deletion failure coverage. The hosted security workflow passes, but required branch protection remains unverified.
- Security release blockers remain documented in `SECURITY_FINDINGS.md` and `SECURITY_POLICY.md`, including cloud infrastructure, guardian verification, and unauthenticated sharing boundaries.
- Claude Opus independent review work is not represented as complete unless its assigned deliverables and checkpoint evidence say so. Public release remains blocked until the documented gates pass.
- Phase 2 local delivery is complete and awaiting Founder review. Phase 3 still requires separate authorization.
- GitHub backup is blocked because the existing repository is public. Do not change repository visibility or expose local work without separate Founder authorization.
