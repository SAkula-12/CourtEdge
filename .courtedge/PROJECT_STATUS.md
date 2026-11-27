# CourtEdge Project Status

> Living document maintained by the CTO and Tech Lead. Updated after each engineering milestone.

## Project Overview
**CourtEdge** — AI-powered tennis match scoring & player development progressive web app.
Local-first, offline-capable, built with Next.js 16.3.6 + React 19 + TypeScript.
**Strategic Mode:** Standalone non-CV platform (Computer Vision indefinitely locked — see `DECISIONS.md` ADR-001).

## Current Phase: Post-Phase 1b

| Phase / Workstream | Status | Notes |
| --- | --- | --- |
| Phase 1: Gametime | ✅ Complete | Live match scoring engine with full tennis rules (`ScoringInterface.tsx`, `matchStore.ts`) |
| Phase 1b: Profile & Junior Safety UI | ✅ Complete | Player profile, onboarding wizard, city search, `/parent-approval` UI |
| Phase 2: My Tennis (Analytics) | ⬜ Not Started | Placeholder page at `src/app/data/page.tsx`; Dexie match/point data already captured |
| Phase 3: Learn & AI Coach | ⬜ Not Started | Placeholder page at `src/app/learn/page.tsx` and non-wired `AIAssistantButton.tsx` |
| Home Hub Integration | ⬜ Incomplete | `src/app/page.tsx` cards render static buttons with no navigation/handlers |
| Security & Minor Privacy Hardening | ⬜ Needed | `/api/share/teaser` mock DB/PII logs + `/parent-approval` client-only open defaults |
| Test Automation & CI/CD | ⬜ Not Started | No unit/E2E test runner or GitHub Actions workflow configured yet |
| Backend Cloud Sync | ⬜ Future | Needed for cross-device live scoring & account claim beyond `BroadcastChannel` |
| PWA Install & Service Worker | ⬜ Not Started | Offline runtime caching & installability not yet configured |
| Computer Vision | 🔒 Locked | **Indefinitely paused** until founder unlocks post-funding & hiring |

## Technical Health Baseline

| Metric | Status | Details |
| --- | --- | --- |
| TypeScript (`npx tsc --noEmit`) | ✅ Pass | 0 type errors |
| ESLint (`npm.cmd run lint`) | ⚠️ 35 errors, 15 warnings | Pre-existing baseline; new changes must add 0 |
| Build (`npx next build --webpack`) | ✅ Pass | All 11 routes build cleanly |
| Build (`next build` Turbopack) | ❌ Fail | Fails on `globals.css` under Node v26/Windows |
| Dev Server (`npm.cmd run dev`) | ✅ Working | Runs at `http://localhost:3000` (outside sandbox) |

## Technical Debt & Backlog Summary
*(Detailed root-cause records live in `.courtedge/DECISIONS.md`)*
1. 35 pre-existing ESLint errors + 15 warnings.
2. `OnboardingWizard.tsx` `canProceed` hook deps & `PlayByPlayTimeline.tsx` cross-game sort order.
3. No automated test suite (`vitest` / Playwright) protecting `matchStore.ts` (1,528 lines).
4. `ScoringInterface.tsx` (1,512 lines) modular decomposition.
5. Security hardening on `/parent-approval` defaults/verification and `/api/share/teaser`.
6. Design token unification (`emerald-*` vs `blue`/`indigo`/`violet` leftovers) & Home dashboard dead CTAs.
