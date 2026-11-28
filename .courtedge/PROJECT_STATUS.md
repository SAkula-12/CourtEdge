# CourtEdge Project Status

> Living document maintained by the CTO and Tech Lead. Updated after each engineering milestone.

## Project Overview
**CourtEdge** — AI-powered tennis match scoring & player development progressive web app.
Local-first, offline-capable, built with Next.js 16.4.6 + React 19 + TypeScript.
**Strategic Mode:** Standalone non-CV platform (Computer Vision indefinitely locked — see `DECISIONS.md` ADR-001).

## Current Phase: Post-Phase 1b

The nine evaluation reports are preserved in the [audit archive](audits/README.md). The Founder approved the player-centered hybrid strategy and foundational engineering. See the [foundation checkpoint](checkpoints/foundational-engineering.md) for implementation and verification status. Customer research materials are prepared for future authorized outreach.

| Phase / Workstream | Status | Notes |
| --- | --- | --- |
| Phase 1: Gametime | ✅ Complete | Live match scoring engine with full tennis rules (`ScoringInterface.tsx`, `matchStore.ts`) |
| Phase 1b: Profile & Junior Safety UI | ✅ Complete | Player profile, onboarding wizard, city search, `/parent-approval` UI |
| Phase 2: My Tennis (Analytics) | ✅ Local complete / Founder review | Read-only local match history, individual analysis, trend comparisons, and evidence-backed response metrics. See the [Phase 2 checkpoint](checkpoints/phase-2-my-tennis.md). |
| Phase 3: Learn & AI Coach | ⬜ Not Started | Placeholder page at `src/app/learn/page.tsx` and non-wired `AIAssistantButton.tsx` |
| Home | Verified local interface | Start or resume GameTime and see recent records from this browser |
| Security & Minor Privacy Hardening | ✅ Local Hardened / 🔒 Cloud Blocked | Baseline HTTP headers/CSP, local privacy/deletion hardening, `SECURITY_POLICY.md`, `SECURITY_FINDINGS.md`, `npm.cmd run security:check`; cloud auth/VPC remain release blockers |
| Test Automation & CI/CD | ⚠️ Partial | 33 local Node regression tests pass (`analytics`, `scoring`, `privacy`, `security`) + `security:check`; the hosted workflow remains at the 17-test baseline until a separately authorized push; no Playwright suite yet |
| Backend Cloud Sync | ⬜ Future | Needed for cross-device live scoring & account claim beyond `BroadcastChannel` |
| PWA Install & Service Worker | ⬜ Not Started | Offline runtime caching & installability not yet configured |
| Computer Vision | 🔒 Locked | **Indefinitely paused** until founder unlocks post-funding & hiring |
| Precision Athletic interface | Revised | See the [professional interface checkpoint](checkpoints/professional-interface.md) for browser and specialist evidence |

## Technical Health Baseline

| Metric | Status | Details |
| --- | --- | --- |
| TypeScript (`npx tsc --noEmit`) | ✅ Pass | 0 type errors |
| ESLint (`npm.cmd run lint`) | ✅ Pass | 0 errors, 0 warnings |
| Build (`npx next build --webpack`) | ✅ Pass | All 11 routes build cleanly |
| Build (`next build` Turbopack) | ❌ Fail | Fails on `globals.css` under Node v26/Windows |
| Dev Server (`npm.cmd run dev`) | ✅ Working | Runs at `http://localhost:3000` (outside sandbox) |

## CI Test Discovery Repair — 2026-11-28

- GitHub Actions failed because `node --test tests` attempted to resolve `tests` as a module path under Node.js 24 on Ubuntu.
- The test script now names all three committed test modules explicitly:
  `node --test tests/privacy.test.mjs tests/scoring.test.mjs tests/security.test.mjs`
- This avoids shell glob expansion differences between Windows and Linux and guarantees all three suites are selected.

## Hosted CI Verification — 2026-11-28

- GitHub Actions run: https://github.com/SAkula-12/CourtEdge/actions/runs/46111871220
- Corrected commit: `bde7081c1dc16b5748a5bb8aa79ac69b74e706bc`
- Hosted result: SUCCESS.
- Ubuntu verification passed checkout, Node.js 24 setup, source security scan, `npm ci`, ESLint, non-incremental TypeScript, all 17 tests, webpack build, production-bundle security scan, and dependency audit.
- Original failure: Node.js 24 on Ubuntu resolved `node --test tests` as a literal module/directory path instead of discovering the committed test modules.

## Technical Debt & Backlog Summary
*(Detailed root-cause records live in `.courtedge/DECISIONS.md`)*
1. No cross-browser or Playwright test suite protecting `matchStore.ts`.
2. `ScoringInterface.tsx` and `matchStore.ts` remain large and are candidates for future decomposition.
3. Security hardening on `/parent-approval` server verification and `/api/share/teaser`.
4. Production PWA install/offline startup and CI/CD remain unconfigured.
5. Design token unification (`emerald-*` vs `blue`/`indigo`/`violet` leftovers) & Home dashboard dead CTAs.

## End-of-Day Repository Finalization — 2026-11-28

- The professional interface redesign, cross-environment organization, security hardening, browser evidence, and independent review records are saved locally.
- Local verification at finalization: TypeScript passes, ESLint passes with 0 warnings, 17/17 regression tests pass, the webpack production build passes, and the security scanner reports 0 violations.
- The UI redesign covers the existing shell, Home, GameTime setup/scoring, profile/onboarding, and unavailable routes. Scoring rules and persisted match state were preserved.
- Remaining limitations: no Playwright/CI suite, no PWA/offline startup, no cross-device live-sharing backend, no real-device accessibility audit, and incomplete cross-tab deletion failure coverage.
- Security release blockers remain documented in `SECURITY_FINDINGS.md` and `SECURITY_POLICY.md`, including cloud infrastructure, guardian verification, and unauthenticated sharing boundaries.
- Claude Opus independent review work is not represented as complete unless its assigned deliverables and checkpoint evidence say so. Public release remains blocked until the documented gates pass.
- Phase 2 local delivery is complete and awaiting Founder review. Phase 3 and the separate engineering organization upgrade require separate authorization.
- GitHub backup is blocked because the existing repository is public. Do not change repository visibility or expose local work without separate Founder authorization.
