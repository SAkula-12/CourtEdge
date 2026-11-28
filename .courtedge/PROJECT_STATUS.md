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
| Phase 2: My Tennis (Analytics) | ⬜ Not Started | Placeholder page at `src/app/data/page.tsx`; Dexie match/point data already captured |
| Phase 3: Learn & AI Coach | ⬜ Not Started | Placeholder page at `src/app/learn/page.tsx` and non-wired `AIAssistantButton.tsx` |
| Home Hub Integration | ⬜ Incomplete | `src/app/page.tsx` cards render static buttons with no navigation/handlers |
| Security & Minor Privacy Hardening | ✅ Local Hardened / 🔒 Cloud Blocked | Baseline HTTP headers/CSP, local privacy/deletion hardening, `SECURITY_POLICY.md`, `SECURITY_FINDINGS.md`, `npm.cmd run security:check`; cloud auth/VPC remain release blockers |
| Test Automation & CI/CD | ⚠️ Partial | 17 Node regression tests pass (`scoring`, `privacy`, `security`) + `security:check`; local `.github/workflows/security.yml` prepared (not pushed); no Playwright suite yet |
| Backend Cloud Sync | ⬜ Future | Needed for cross-device live scoring & account claim beyond `BroadcastChannel` |
| PWA Install & Service Worker | ⬜ Not Started | Offline runtime caching & installability not yet configured |
| Computer Vision | 🔒 Locked | **Indefinitely paused** until founder unlocks post-funding & hiring |
| Precision Athletic Refinement | ✅ Complete | Shared dark premium shell, truthful Home, updated GameTime setup, profile/onboarding correction, browser captures, and responsive checks |

## Technical Health Baseline

| Metric | Status | Details |
| --- | --- | --- |
| TypeScript (`npx tsc --noEmit`) | ✅ Pass | 0 type errors |
| ESLint (`npm.cmd run lint`) | ✅ Pass | 0 errors, 0 warnings |
| Build (`npx next build --webpack`) | ✅ Pass | All 11 routes build cleanly |
| Build (`next build` Turbopack) | ❌ Fail | Fails on `globals.css` under Node v26/Windows |
| Dev Server (`npm.cmd run dev`) | ✅ Working | Runs at `http://localhost:3000` (outside sandbox) |

## Technical Debt & Backlog Summary
*(Detailed root-cause records live in `.courtedge/DECISIONS.md`)*
1. No cross-browser or Playwright test suite protecting `matchStore.ts`.
2. `ScoringInterface.tsx` and `matchStore.ts` remain large and are candidates for future decomposition.
3. Security hardening on `/parent-approval` server verification and `/api/share/teaser`.
4. Production PWA install/offline startup and CI/CD remain unconfigured.
5. Design token unification (`emerald-*` vs `blue`/`indigo`/`violet` leftovers) & Home dashboard dead CTAs.
