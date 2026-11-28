# Recovered Antigravity report

- Baseline checkout: `5071aa5`
- Parent conversation: `3ee7812e-0818-426c-a40f-4f2b121846fa`
- Specialist conversation: `60837df6-abde-498c-b9a6-724aebef4559`
- Saved message: `f06c3caa-49be-464c-ab35-8da3549da53e.json`
- Saved timestamp: `2026-11-27T22:00:50.820544300Z`

Historical specialist output. Assertions, citations, and proposals retain their original status. See the [archive index](README.md) for corroboration and outstanding work.

---

### Read-Only DevOps, Infrastructure & PWA Readiness Audit

No files were modified and no packages were installed. Verified via file inspection and read-only `npm.cmd run lint` / filesystem checks (`Node v26.13.1`, `npm 11.20.0`).

---

### 1. Production Deployment Readiness

* **Deployment Targets (Vercel vs. Cloudflare):**
  * **Vercel (Best Immediate Fit):** Supports Next.js `16.3.6` App Router + API Route Handler (`src/app/api/share/teaser/route.ts`) with zero adapter friction and built-in `.next/cache` persistence.
  * **Cloudflare:** Per `node_modules/next/dist/docs/01-app/02-guides/deploying-to-platforms.md`, Next.js requires a Node.js server (`next start`) or a community/Workers adapter (e.g., OpenNext) for Route Handlers and SSR. A static export (`output: 'export'`) would break `src/app/api/share/teaser/route.ts` unless moved to an external Worker/API.
* **Managed Backend Gaps (Launch Blocker for Multi-Device / Viral Flows):**
  * `src/app/api/share/teaser/route.ts` uses an ephemeral in-memory `Set<string>()` (`mockEmailLogDb`), logs plain-text emails/stats to `console.log`, and has no rate limiting or real email provider (Resend/Postmark).
  * `src/hooks/useLiveMatch.ts` is a `setTimeout` mock (lines 50–57) with commented-out Firestore/Supabase listeners; `src/app/claim-match/page.tsx` (line 29) and `src/app/live-score/[matchId]/page.tsx` (lines 18–35) lack real backend token/auth validation.
  * **Needs:** Managed Postgres + Auth + Realtime (e.g., Supabase) for cross-device live scoring/claiming, a transactional email provider, and persistent rate limiting before public production launch.
* **Node Version Compatibility:**
  * Local environment runs **Node `v26.13.1`** / **npm `11.20.0`**, while `package.json` specifies **no `"engines"` field** and uses `"@types/node": "^20"`. Managed hosts/CI default to LTS (Node 20/22) unless pinned—recommend adding `"engines"` (or `.nvmrc`) targeting an LTS Node release and matching it in CI.
* **Next.js 16.3.6 Webpack vs. Turbopack Quirk & Config Drift:**
  * `package.json` sets `"build": "next build"`, which defaults to Turbopack in Next.js 16 and fails on Windows/Node v26 with `TurbopackInternalError` on `src/app/globals.css` (`@import "tailwindcss";` with `@tailwindcss/postcss` v4 in `postcss.config.mjs`). Production builds currently require `npx next build --webpack` (ADR-004).
  * **Minor config drift:** `src/app/globals.css` (lines 11–12, 25) references `--font-geist-sans`/`--font-geist-mono` and `Arial`, whereas `src/app/layout.tsx` (line 7) loads `Inter` via `next/font/google`; `README.md` is still the stock `create-next-app` template.

---

### 2. Offline PWA Readiness for Real Tennis Courts

* **Current Verdict: Fails cold-start offline at the court.**
  * **No Web App Manifest:** Neither `src/app/manifest.ts`, `src/app/manifest.webmanifest`, nor `public/manifest.json` exists. `public/` only holds stock SVGs (`file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`). `src/app/layout.tsx` (lines 9–12) lacks manifest/Apple PWA metadata and `192x192` / `512x512` PNG icons.
  * **No Service Worker:** No `sw.js`, no Serwist/Workbox dependency in `package.json`, and `next.config.ts` is empty (`const nextConfig: NextConfig = {};`).
  * **Cold-Start Failure Risk:** While Dexie (`src/lib/db.ts`), Zustand `localStorage`, and `BroadcastChannel` work offline *after* a page is loaded, opening an installed shortcut or refreshing `/gametime` at a court with no/poor signal ("lie-fi") fails immediately because HTML documents, `/_next/static/*` JS/CSS chunks, and self-hosted `Inter` font files are not cached by a Service Worker. (Even Next.js `experimental.useOffline` in `offline-support.md` explicitly states full page reloads offline still fail without a Service Worker.)
  * **Network-Dependent Client Calls to Account For in SW Caching:**
    * `src/components/gametime/GuestMatchTransferUI.tsx` (line 50) posts to `/api/share/teaser` (must be `NetworkOnly` / queued, never cached).
    * `src/components/profile/GlobalCitySearch.tsx` (line 43) fetches `https://nominatim.openstreetmap.org/search` directly from the client (needs graceful offline degradation).
  * **Recommended Path (per `progressive-web-apps.md` line 674):** Use `@serwist/next` (compatible with the required `--webpack` production build) + `src/app/manifest.ts` + PNG icons + precaching of app shell/static chunks/fonts + offline fallback route, tested against `npx next build --webpack` + `next start`.

---

### 3. Missing Engineering Infrastructure

| Area | Current State | Exact Gap & Recommendation |
| --- | --- | --- |
| **CI/CD** | Missing (no `.github/` directory) | Add `.github/workflows/ci.yml` running `npx tsc --noEmit`, `npm.cmd run lint`, tests, `npx next build --webpack`, and `npm audit --audit-level=high` with `.next/cache` caching (`ci-build-caching.md`). |
| **Automated Tests** | Missing (0 test deps, 0 spec files) | Add `vitest` + `fake-indexeddb` + `@testing-library/react` for `src/stores/matchStore.ts` (1,528 lines) and `src/lib/db.ts`, plus `@playwright/test` for E2E & offline SW tests. |
| **Telemetry & Error UI** | Missing | No Sentry (`@sentry/nextjs`), OpenTelemetry, or `src/app/error.tsx` / `global-error.tsx`. Errors only hit `console.error` (`teaser/route.ts`, `useLiveMatch.ts`). |
| **Env Management** | No `.env.example`; 0 `process.env` in `src/` | `.gitignore` (line 34) ignores `.env*` without `!.env.example`. Add `!.env.example` and `.env.example` before adding backend/email/Sentry/VAPID keys. |
| **Security Headers** | Missing (`next.config.ts` is empty) | Configure `poweredByHeader: false` and `headers()` per `progressive-web-apps.md`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, CSP (allowing `nominatim.openstreetmap.org` if kept client-side), plus strict `Cache-Control: no-cache, no-store, must-revalidate` and CSP on `/sw.js`. |

---

### 4. Complexity & Sequencing Estimate

#### Observed ESLint Baseline (`npm.cmd run lint`: **35 errors, 15 warnings**)
* `react-hooks/set-state-in-effect`: **14 errors** (`ScoringInterface.tsx`, `useLiveMatch.ts`, `parent-approval/page.tsx`, `dashboard/match/[matchId]/page.tsx`, `GlobalCitySearch.tsx`, `useSpeechToText.ts`)
* `@typescript-eslint/no-explicit-any`: **12 errors** (`claim-match/page.tsx`, `dashboard/match/[matchId]/page.tsx`, `parent-approval/page.tsx`, `useLiveMatch.ts`, `GuestMatchTransferUI.tsx`, `ScoringInterface.tsx`, etc.)
* `react/no-unescaped-entities`: **5 errors** (`src/app/page.tsx`, etc.)
* `react-hooks/static-components`: **4 errors** (`src/app/parent-approval/page.tsx` lines 100, 106, 112, 118)
* `@typescript-eslint/no-unused-vars`: **12 warnings**
* `react-hooks/exhaustive-deps`: **3 warnings** (`OnboardingWizard.tsx`, `useLiveMatch.ts`)

#### Recommended Sequence & Effort
1. **Infra Hygiene & Security Headers (~0.5 day | Low):** Update `package.json` (`engines`, consider `--webpack` build script or documented CI flag), add `!.env.example` + `.env.example`, and add global security headers + `poweredByHeader: false` in `next.config.ts`.
2. **ESLint Baseline Cleanup (~0.5–1.5 days | Low–Medium):** Clear all 35 errors and 15 warnings (including the real `OnboardingWizard.tsx` stale `useCallback` deps bug and `parent-approval/page.tsx` inline component creation) so CI starts as a strict 0-error gate.
3. **GitHub Actions CI + Vitest Unit Suite (~1–2 days | Low–Medium):** Wire CI checks first, then cover `matchStore.ts` scoring rules and `db.ts` recovery with `vitest` + `fake-indexeddb` before any large scoring refactors.
4. **Offline PWA + Playwright Offline E2E (~1.5–2.5 days | Medium):** Add `src/app/manifest.ts`, PNG icons in `public/`, `@serwist/next` service worker + `/sw.js` headers in `next.config.ts`, and Playwright verification against `npx next build --webpack` + `next start` in offline mode.
5. **Telemetry & Managed Backend (~2–4 days | Medium–High):** Add `global-error.tsx` + Sentry, and replace the mocks in `/api/share/teaser`, `useLiveMatch.ts`, and `/parent-approval` with persistent DB, auth/token verification, email dispatch, and rate limiting.

**Files Inspected:**
* `c:\Users\akula\CourtEdge\package.json`
* `c:\Users\akula\CourtEdge\next.config.ts`
* `c:\Users\akula\CourtEdge\tsconfig.json`
* `c:\Users\akula\CourtEdge\eslint.config.mjs`
* `c:\Users\akula\CourtEdge\postcss.config.mjs`
* `c:\Users\akula\CourtEdge\src\app\layout.tsx`
* `c:\Users\akula\CourtEdge\src\app\globals.css`
* `c:\Users\akula\CourtEdge\.gitignore`
* `c:\Users\akula\CourtEdge\README.md`
* `c:\Users\akula\CourtEdge\src\app\api\share\teaser\route.ts`
* `c:\Users\akula\CourtEdge\src\hooks\useLiveMatch.ts`
* `c:\Users\akula\CourtEdge\src\components\profile\GlobalCitySearch.tsx`
* `c:\Users\akula\CourtEdge\node_modules\next\dist\docs\01-app\02-guides\progressive-web-apps.md`
* `c:\Users\akula\CourtEdge\node_modules\next\dist\docs\01-app\02-guides\offline-support.md`
* `c:\Users\akula\CourtEdge\node_modules\next\dist\docs\01-app\02-guides\deploying-to-platforms.md`
* `c:\Users\akula\CourtEdge\node_modules\next\dist\docs\01-app\02-guides\ci-build-caching.md`
* `c:\Users\akula\CourtEdge\node_modules\next\dist\docs\01-app\02-guides\production-checklist.md`
