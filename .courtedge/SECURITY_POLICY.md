# CourtEdge Permanent Security Policy

> **Status:** Mandatory for all CourtEdge engineering agents across Antigravity, Codex, Claude Opus, and GitHub Copilot.
> **Owner:** `courtedge-security` (with CTO and Tech Lead enforcement).  
> **Standards Baseline:** OWASP ASVS (Level 2 target for commercialization), OWASP Top 10, COPPA / GDPR-K / CPRA principles, and CourtEdge ADR-001 (Computer Vision lock).

---

## 1. Secure Coding Standards

- **No Unsafe Sinks:** Never use `dangerouslySetInnerHTML`, `innerHTML`, `eval()`, `new Function()`, or unvalidated HTML template interpolation.
- **Strict TypeScript & Schema Validation:** All external inputs (API request bodies, URL parameters, QR payloads, `BroadcastChannel` messages, `localStorage`/IndexedDB deserialization) must be validated with explicit runtime type/bounds checks before use.
- **Safe Error Handling:** Never return raw stack traces, internal file paths, database errors, or unredacted user input in API responses or UI error banners.
- **URL & Redirect Safety:** Validate `matchId` and resource identifiers at route boundaries and wrap interpolated query/path parameters with `encodeURIComponent`. Reject arbitrary external redirect targets.
- **ADR-001 Technical Enforcement:** `Permissions-Policy: camera=()` must remain active, and no camera, pose, or computer-vision packages may be installed without explicit Founder authorization.

## 2. Secret Management Requirements

- **Server-Only Secrets:** Never prefix private API keys, database URLs, auth secrets, webhook secrets, or signing keys with `NEXT_PUBLIC_`. Any `NEXT_PUBLIC_` variable is compiled into public client JavaScript bundles.
- **Environment Hygiene:** Keep `.env` and `.env.local` out of Git (`.gitignore` `.env*` with `!.env.example`). Document required variables safely in `.env.example` with empty/placeholder values only.
- **Zero Secrets in Code/Logs/Artifacts:** Never commit credentials, private keys, or bearer tokens in source files, tests, screenshots, or `.courtedge/` docs. If a credential is ever discovered, do not print its value—record its file/commit location safely and trigger immediate revocation/rotation.
- **Automated Scanning:** Run `npm.cmd run security:check` before every security-sensitive commit and after production builds to scan source files and `.next/static` bundles.

## 3. Authentication & Authorization Standards

- **Browser-Local State Is Never Auth:** `localStorage`, `sessionStorage`, IndexedDB, URL query parameters (`?access=`, `?token=`), and `BroadcastChannel` messages must never be treated as proof of identity, role, or guardian approval.
- **Future Cloud Auth Requirements:** Before enabling multi-user accounts, coach dashboards, or cross-device sync, implement:
  - Server-verified sessions (`HttpOnly`, `Secure`, `SameSite=Lax` cookies).
  - A `server-only` Data Access Layer (DAL) enforcing RBAC/ABAC and row-level ownership (`PLAYER`, `PARENT`, `COACH`, `ADMIN`, scoped `TEMP_SCORER`, `SPECTATOR`).
  - CSPRNG 256-bit capability tokens (stored SHA-256 hashed, short TTL, bound to `matchId` + `role`) for temporary co-scoring/spectator links—never weak `Math.random()` codes or query-param authorization flags.
- **Prototype Containment:** Unauthenticated or mock collaboration routes (`/live-score`, `/live-view`, `/claim-match`, `/dashboard/match`, `/parent-approval`, `/api/share/teaser`) must remain disabled/contained until backend auth, verifiable parental consent, and ownership checks are implemented and approved.

## 4. API Security Requirements

- **Input Validation & Size Limits:** All `/api/**` routes must enforce strict schema validation (type, format, max length, character restrictions against header/log injection) and reject malformed JSON with `400`.
- **No PII in Logs:** Never log plaintext emails, player/opponent names, locations, or raw request/error payloads in API route handlers (`console.log`/`info`/`debug`/`warn`/`error` with unredacted data prohibited in `src/app/api/**`).
- **Rate Limiting & Abuse Prevention (Pre-Production Requirement):** Before exposing live APIs publicly, implement durable distributed rate limiting (per-IP and per-recipient), CSRF/Origin verification, and bot protection (e.g., Turnstile) rather than volatile in-memory `Set`/`Map` structures.
- **Future AI Cost & Prompt Controls:** When AI coaching/analysis is authorized, enforce per-user quotas, server-side token/spend caps, PII redaction (pseudonyms + age bracket), prompt-injection delimiters around user notes/transcripts, and zero-data-retention vendor agreements.
- **Least Privilege:** Future external integrations (email, geocoding proxy, database, LLM) must use least-privilege scoped API keys and server-side proxies.

## 5. Data Protection & Privacy Requirements

- **Local-First Truthfulness:** Clearly communicate that current data resides in browser `localStorage` and IndexedDB (`CourtEdgeDB`). Never display simulated cloud sync or verified backup states.
- **Data Minimization:** Collect only necessary fields. The local app accepts optional adult city and country labels. Geolocation and third-party geocoding remain disabled. Reintroducing either requires a reviewed privacy and provider-compliance design.
- **Data Deletion:** `Delete Local Data` must clear `profileStore`, remove `courtedge-profile` from `localStorage`, reset in-memory `matchStore` state, and delete `CourtEdgeDB` IndexedDB. Distinguish confirmed deletion, partial failure, and a failure to reopen the empty database. Close other tabs when deleting data. Local deletion does not guarantee cross-tab atomicity or remove records held by external services.
- **Browser Messaging (`BroadcastChannel`):** All cross-tab envelopes must validate exact action/status enums, non-empty `matchId`/`sessionId`, and finite numeric score fields; `PRIMARY` must never execute unauthenticated remote point/undo mutations.
- **Third-Party Calls & Speech Privacy:** Disclose external transmissions (browser Web Speech API audio processing) visibly on-screen and stop speech auto-restart loops immediately on fatal/offline errors (`not-allowed`, `service-not-allowed`, `audio-capture`, `network`, `language-not-supported`).
- **Future Cloud Data Lifecycle:** Before cloud launch, implement authenticated JSON/CSV export, cascading hard-delete across DB/logs/client storage, user-partitioned IndexedDB, encryption in transit/at rest, and automated retention TTLs.

## 6. Junior Safety Requirements (COPPA / GDPR-K / PRD §49)

- **Safety-by-Default:** All minor `ParentPermissions` (`publicNameDisplay`, `matchDataSharing`, `locationProcessing`, `recruitingDiscoverability`) must default to `false`.
- **Local Containment:** `containJuniorProfile()` must strip `location` and unverified `parentEmail`, force all 4 permissions to `false`, and prevent client-side `APPROVED` status for minors until server-side Verifiable Parental Consent (VPC) exists.
- **UI Gate & Redaction Defense-in-Depth:** Any UI or export surface displaying sharing/visibility status or minor names must use `formatDisplayName()` and require `parentConsent?.status === 'APPROVED' && parentConsent.permissions.<flag> === true`. Browser-vendor dictation is restricted to an explicitly adult self-reported age in the local app. Missing, malformed and junior ages deny access. Local age is not verified identity. Junior access requires separately reviewed consent and production safeguards.
- **Legal/Privacy Review Gate:** Before collecting `<13` (COPPA) or `<16` (GDPR-K) personal data in the cloud, enabling voice-to-cloud for minors, or launching recruiting/sharing, obtain qualified legal/privacy review and implement FTC-compliant VPC, age-gate-before-PII, and immutable consent audit logs.

## 7. Dependency & Supply-Chain Security

- **Lockfile Discipline:** Commit `package-lock.json` and install deterministically (`npm.cmd ci`). Specify Node `engines` in `package.json`.
- **Zero-Vulnerability Baseline:** Run `npm.cmd audit` before releases and dependency updates. Address `high`/`critical` CVEs immediately; document any accepted or unpatchable transitive risks.
- **Minimal Dependencies:** Avoid unnecessary packages; justify every new dependency against maintenance health, license, bundle impact, and ADR-001 compliance.

## 8. Security Testing Requirements

- Every security-sensitive change must pass:
  1. `npm.cmd run security:check` (secrets, unsafe sinks, API logging, ADR-001 deps, headers config, client bundle scan).
  2. `npm.cmd test` (including `tests/privacy.test.mjs` and `tests/security.test.mjs`).
  3. `npx tsc --noEmit --incremental false` (0 errors) and `npm.cmd run lint` (0 errors/warnings).
  4. `npx next build --webpack` (for config, routing, or multi-file changes).
- **Automated Scanner Limitations:** `scripts/security-check.mjs` uses deterministic regex and static AST-free pattern matching; it cannot detect arbitrary high-entropy secrets that do not match known prefixes, obfuscated payloads, or runtime/server misconfigurations. It supplements—never replaces—`npm.cmd audit`, live HTTP/CSP browser testing, and independent `courtedge-security` review.

## 9. Mandatory Independent Security Reviews

- `courtedge-security` (`model: pro`) has **mandatory review and block authority** over:
  - `/api/**`, `/parent-approval`, `/claim-match`, `/live-score`, `/live-view`, `/dashboard/match`
  - `profileStore.ts`, `OnboardingWizard.tsx`, `GlobalCitySearch.tsx`, `src/app/profile/page.tsx`
  - `next.config.ts` security headers/CSP, authentication, sharing, AI prompts, and dependency additions.
- Resolve or explicitly contain open critical and high findings before accepting any affected local change. Public release remains blocked until all applicable production requirements are verified, including a fresh build, runtime headers, privacy and authorization controls, and confirmed CI execution. Record evidence against the reviewed commit and distinguish historical evidence from current checks.

## 10. Incident Response Procedures

1. **Detect & Contain:** Disable affected route/feature flag or revoke compromised credential immediately.
2. **Preserve Evidence:** Capture commit hash, affected routes/components, and sanitized error indicators without copying PII or secrets into public logs.
3. **Remediate & Verify:** Fix root cause, add regression test, pass `courtedge-security` + `courtedge-qa` gates, and rotate any exposed secrets.
4. **Notify (Post-Launch):** Follow applicable breach notification timelines (COPPA/GDPR/state law) once cloud/user accounts exist.

## 11. Vulnerability Reporting

- Agents and contributors must report discovered vulnerabilities in `.courtedge/SECURITY_FINDINGS.md` with severity, reproduction/exploit path, evidence, and remediation status—never silently suppress or work around security controls.

## 12. Production Deployment Security Gates

Public deployment is **BLOCKED** until all release-blocking items in `.courtedge/SECURITY_FINDINGS.md` are resolved, including:
- Server-side authentication, RBAC/DAL, and user-partitioned storage.
- Server-side Verifiable Parental Consent (VPC), `<13` COPPA voice/PII gates, and legal/privacy sign-off for minors.
- Server-side Nominatim geocoding proxy (`/api/locations/search`) with rate limiting and caching (`SEC-008`).
- Distributed rate limiting, Turnstile/auth, and persistent storage for API routes.
- Production HTTPS/HSTS enforcement, nonce-based or SRI strict CSP (removing `'unsafe-inline'` for `script-src` while preserving PWA offline capability), and live `npm audit` pass.

## 13. Periodic Security Assessments

- Run `npm.cmd run security:check` and `npm.cmd audit` at every milestone boundary and before any major release or new backend integration.
- Re-assess `.courtedge/SECURITY_FINDINGS.md` whenever architecture changes (e.g., Phase 2 Analytics, auth/sync introduction, or AI coaching).

### Evidence and secret scope

Run the scanner on the review tree and on fresh client artifacts. For tracked paths it scans both the staged Git index blob and the working-tree file; for untracked paths it scans the working-tree file. The scanner covers supported textual patterns in versionable files and selected static asset formats. Ignored files, binary objects, Git history, and unknown credential formats require separate handling. Record locations only and rotate any confirmed secret. Never add production credentials to development builds. Server-only secrets belong in server-only modules and must stay out of Next.js config `env`, serialization, logs and public build inputs. Treat a passing scan as one control.
