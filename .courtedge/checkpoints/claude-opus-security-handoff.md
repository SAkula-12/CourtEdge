# Claude Opus Independent Security Review Handoff

> **Purpose:** Enable Claude Opus (once usage quota replenishes) to independently audit the entire cybersecurity hardening phase without relying on the implementing agent's conclusions.  
> **Baseline Commit:** `3d945bc`  
> **Target State:** Working tree (staged/committed locally on `main` — see commit hashes in `security-hardening.md` and final report).

---

## 1. Original Security Findings (Recovered Baseline at `3d945bc`)

From `.courtedge/audits/06-security-and-privacy.md` (baseline `5071aa5`) and `3d945bc` inspection:
- `3d945bc` / `177c3b6` / `6106fc6` had already disabled prototype collaboration routes (`/live-score`, `/live-view`, `/claim-match`, `/dashboard/match`, `/parent-approval`, `/api/share/teaser` -> `503`), added `containJuniorProfile()` in `profileStore.ts`, rounded GPS to `0.1°` in `GlobalCitySearch.tsx`, and added `isValidSyncEnvelope()` in `ScoringInterface.tsx`.
- Remaining gaps at `3d945bc`:
  1. Zero HTTP security headers or CSP in `next.config.ts` (`X-Powered-By` enabled).
  2. No `.env.example`, no `engines` field, and no automated local security scan script.
  3. `profile/page.tsx:410` checked `matchDataSharing` without `status === 'APPROVED'`; `Delete Local Data` left `courtedge-profile` in `localStorage` and active `matchStore` state intact, and lacked `try/catch` around `db.delete()`.
  4. `containJuniorProfile` failed open on `age: NaN` or `age: undefined` with missing `isMinor`; `OnboardingWizard.tsx` allowed `NaN` from `parseInt`; no `formatDisplayName` redaction helper existed.
  5. `GlobalCitySearch.tsx` lacked `AbortController`, `res.ok` checks, `Number.isFinite` coordinate validation, `display_name` string check, and low-accuracy geolocation options.
  6. Web Speech API (`useSpeechToText.ts`, `ScoringInterface.tsx`, `NotesPanel.tsx`) lacked visible mobile disclosure, looped on offline/fatal errors (`network`, `audio-capture`), and had no `<13` COPPA runtime gate.
  7. `isValidSyncEnvelope` in `ScoringInterface.tsx` did not validate `score` booleans/enums or `setup` string fields, and had no unit tests.
  8. No permanent `SECURITY_POLICY.md` or `SECURITY_FINDINGS.md`.

---

## 2. Meaningful Security Changes & Affected Files

- `next.config.ts`: Added `poweredByHeader: false` and `headers()` returning `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(self), geolocation=(self), payment=(), usb=(), interest-cohort=()`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `X-DNS-Prefetch-Control: off`, plus production-only `Strict-Transport-Security` and `upgrade-insecure-requests`.
- `.env.example`, `.gitignore`, `package.json`: Added safe env template, `!.env.example` exception, `"node": ">=20.0.0"` engine, and `"security:check"` script.
- `src/lib/privacy.ts`: Added `formatDisplayName()` (First Name + Last Initial redaction for unapproved minors) and `isVoiceDictationAllowed()` (blocks `<13` browser cloud speech).
- `src/lib/syncValidation.ts`: Extracted and hardened `isValidSyncEnvelope()` (validates finite score numbers, `currentServer`, booleans, `setup.playerName`/`opponentName` strings, `setsPlayed` array).
- `src/stores/profileStore.ts`: Hardened `containJuniorProfile()` to fail closed on `NaN` or `undefined` `age`.
- `src/components/profile/OnboardingWizard.tsx`: Enforced integer `age` (`5..99`) and fail-closed `isMinor` evaluation.
- `src/components/profile/GlobalCitySearch.tsx`: Added `AbortController` to both `/search` and `/reverse`, `res.ok` checks, `Number.isFinite` and `display_name` guards, and `{ enableHighAccuracy: false, maximumAge: 600000, timeout: 10000 }`.
- `src/app/profile/page.tsx`: Gated Coach Data Sharing on `APPROVED && matchDataSharing`; hardened `Delete Local Data` with `localStorage.removeItem('courtedge-profile')`, `useMatchStore.getState().resetMatch()`, and `try/catch` + `role="alert"` error banner.
- `src/hooks/useSpeechToText.ts`, `src/components/gametime/ScoringInterface.tsx`, `src/components/gametime/NotesPanel.tsx`: Stopped speech restart loops on `not-allowed`, `service-not-allowed`, `audio-capture`, `network`, `language-not-supported`; fixed `toggle()` `catch` state reset; added visible mobile speech disclosure and `<13` COPPA gate.
- `scripts/security-check.mjs`, `tests/security.test.mjs`, `tests/privacy.test.mjs`: Added automated security checks (`--require-build` for `.next/static`) and 4 new regression tests (total 16).
- `.courtedge/SECURITY_POLICY.md`, `.courtedge/SECURITY_FINDINGS.md`, `.courtedge/DECISIONS.md` (ADR-010), `.courtedge/PROJECT_STATUS.md`, `.agents/rules/courtedge-security-privacy.md`, `.agents/rules/cto-orchestration.md`, `.github/copilot-instructions.md`, `AGENTS.md`: Permanent governance integration.

---

## 3. Architectural Decisions & Trade-Offs

- **ADR-010 (Static Offline-First CSP Trade-Off):** `next.config.ts` retains `'unsafe-inline'` in `script-src` and `style-src` so statically prerendered offline-first pages hydrate without forcing dynamic SSR (`await connection()`) via `src/proxy.ts` nonces. Tech Lead explicitly flagged that `src/proxy.ts` dynamic nonces conflict with future offline Service Worker HTML caching, recommending evaluation of App Router SRI hashes or route-segmented CSP before commercialization.

---

## 4. Verification Results & Limitations

| Check | Outcome | Notes / Scope |
| --- | --- | --- |
| `npm.cmd run lint` | PASS (0 errors, 0 warnings) | Verified after final code edit |
| `npm.cmd test` | PASS (16/16) | 10 scoring, 3 privacy, 3 security tests |
| `.\node_modules\.bin\tsc.cmd --noEmit --incremental false` | PASS (0 errors) | Verified after final code edit |
| `.\node_modules\.bin\next.cmd build --webpack` | PASS (11/11 routes) | Run outside sandbox (`BypassSandbox: true`) due to Windows sandbox `EPERM` on `mkdir` and `fonts.googleapis.com` network fetch |
| `npm.cmd run security:check -- --require-build` | PASS | Scans 43+ source/config files + `.next/static` client chunks |
| `npm.cmd audit --json` | PASS (0 vulns, 444 deps) | Run outside sandbox at `3d945bc` baseline (`package-lock.json` unchanged); fails in offline sandbox |
| Live `next start` HTTP header probe | PASS | Verified on final production build (`127.0.0.1:3106`): `/`, `/profile`, `/gametime`, `/parent-approval`, `/live-score/test` (`200`, all security headers, `X-Powered-By` absent) & `/api/share/teaser` (`503`) |
| Interactive browser verification (`browser` subagent on `127.0.0.1:3106`) | PASS | Verified 0 CSP/console errors across 7 routes; `<13` onboarding (`Synthetic Junior`, age `12`) hid mic & showed `<13` speech notice; `Delete Local Data` + full reload wiped profile & match; adult GPS handling showed `"Unknown City, United States"` with 0 raw coords & 0 errors |
| Synthetic secret-fixture tests (`tests/security.test.mjs`) | PASS | Verified `scanContentForSecrets` and `scanContentForUnsafeSinks` fail on synthetic `sk-...`, `ghp_...`, `NEXT_PUBLIC_*_SECRET`, `dangerouslySetInnerHTML`, `innerHTML`, `eval()` |

---

## 5. Remaining Risks, Unverified Assumptions & Production Release Blockers

1. **Public Release Blockers (Must NOT deploy publicly until resolved):**
   - `SEC-002`: No server-side Verifiable Parental Consent (VPC); client `localStorage` age/consent can be edited locally.
   - `SEC-003` / `SEC-004`: Disabled cross-device live sharing & unauthenticated `BroadcastChannel`; `matchStore` actions do not check `state.role`.
   - `SEC-005` / `SEC-006`: Disabled `/api/share/teaser`, `/claim-match`, `/dashboard/match` (no auth, DAL, or distributed rate limiting).
   - `SEC-007`: `'unsafe-inline'` remains in `script-src`/`style-src` CSP; `Permissions-Policy` allows `microphone=(self)` and `geolocation=(self)` globally.
   - `SEC-008`: `GlobalCitySearch.tsx` still calls `nominatim.openstreetmap.org` directly from the browser (needs `/api/locations/search` backend proxy).
   - `SEC-013`: No CI workflow runs `npm audit` or `security:check` automatically.
2. **Areas Warranting Deeper Independent Review by Claude Opus:**
   - Whether `formatDisplayName()` should be wired into `MatchSetupForm` / `ScoringInterface` / `PlayByPlayTimeline` immediately or wait for multi-user sharing.
   - Whether `useMatchStore.getState().resetMatch()` in `Delete Local Data` should also clear `unsyncedCount`, `pendingApprovalRequest`, `waitingForApproval`, and `writeError` (flagged by Security Engineer as non-blocking medium hygiene).
   - Final reconciliation of CSP nonce vs SRI strategy alongside future PWA Service Worker architecture.

## Current handoff

The earlier tables describe Gemini's historical evidence. The committed baseline had 17 tests and requires Node 22.18 or newer. A local Ubuntu/Node 24 workflow exists. Hosted execution remains unverified. Resume from the [independent checkpoint](independent-security-review.md), the [policy](../SECURITY_POLICY.md), and the [findings register](../SECURITY_FINDINGS.md). Review strict CSP with the planned offline rendering model, cross-tab deletion coordination, remote authorization and independently verified guardian consent before public release.
