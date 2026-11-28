# Recovered Antigravity report

- Baseline checkout: `5071aa5`
- Parent conversation: `3ee7812e-0818-426c-a40f-4f2b121846fa`
- Specialist conversation: `d89f07df-0073-48ef-9cc2-97b612a6c406`
- Saved message: `b6fda346-f3a5-4509-8933-a3ae73b20961.json`
- Saved timestamp: `2026-11-27T22:01:33.584397200Z`

Historical specialist output. Assertions, citations, and proposals retain their original status. See the [archive index](README.md) for corroboration and outstanding work.

---

## Security Review: CourtEdge Codebase (Pre-Cloud / Post-Phase 1b Audit)
**Verdict:** FAIL (for production/cloud/minor launch — contains critical privacy-by-default violations, client-bypassable consent & live-match authorization, unhardened API prototype, and missing HTTP security headers)
**Scope:**
- Consent & Profile: `src/app/parent-approval/page.tsx`, `src/stores/profileStore.ts`, `src/components/profile/OnboardingWizard.tsx`, `src/app/profile/page.tsx`, `src/models/types.ts`
- API & Sharing/Transfer: `src/app/api/share/teaser/route.ts`, `src/components/gametime/GuestMatchTransferUI.tsx`, `src/app/claim-match/page.tsx`
- Live Scoring / Spectator / Sync: `src/app/live-score/[matchId]/page.tsx`, `src/app/live-view/[matchId]/page.tsx`, `src/app/dashboard/match/[matchId]/page.tsx`, `src/components/share/MatchShareModal.tsx`, `src/components/share/MatchShareQR.tsx`, `src/components/gametime/ScoringInterface.tsx`, `src/hooks/useLiveMatch.ts`, `src/stores/matchStore.ts`, `src/app/gametime/page.tsx`, `src/app/layout.tsx`
- Location / Speech / Local DB: `src/components/profile/GlobalCitySearch.tsx`, `src/hooks/useSpeechToText.ts`, `src/lib/db.ts`, `src/components/gametime/PlayByPlayTimeline.tsx`, `src/components/gametime/NotesLog.tsx`
- Platform Config & Supply Chain: `next.config.ts`, `package.json`, `package-lock.json` (`npm.cmd audit --json`)

---

## 1. Verified Vulnerabilities & Privacy Violations in Current Code

### A. Junior Safety, Privacy-by-Default & COPPA / GDPR-K Compliance

- **[CRITICAL] Privacy-by-Default Violation (`ParentPermissions` Default to `true`)** — `src/components/profile/OnboardingWizard.tsx:229-238`, `src/app/parent-approval/page.tsx:14-19`, `src/app/profile/page.tsx:405-420`
  - **Risk / Exploit Path:** Onboarding creates minor `parentConsent` with `status: 'PENDING'` yet sets all 4 sensitive permissions (`publicNameDisplay`, `matchDataSharing`, `locationProcessing`, `recruitingDiscoverability`) to `true`. `ParentApprovalPage` also initializes all 4 toggles to `true`. Even while `status === 'PENDING'`, `ProfilePage` (`src/app/profile/page.tsx:409`) checks `permissions.matchDataSharing` without checking `status === 'APPROVED'` and renders `"Coach Data Sharing: Enabled"`. Violates PRD §§48, 49, 60 ("No junior player's private data should be public by default") and COPPA / GDPR-K / CPRA opt-in rules.
  - **Remediation:** Initialize all 4 `ParentPermissions` flags to `false` in `OnboardingWizard.tsx:232-237` and `ParentApprovalPage` (`src/app/parent-approval/page.tsx:14-19`). Gate every downstream consumer on `parentConsent?.status === 'APPROVED' && parentConsent.permissions.<flag> === true`.

- **[CRITICAL] Zero Verifiable Parental Consent (VPC), Self-Approval & Trivial Age-Gate Bypass** — `src/app/parent-approval/page.tsx:29-49`, `src/stores/profileStore.ts:28-64`, `src/components/profile/OnboardingWizard.tsx:181, 191, 240-260, 369-378, 430-433`, `src/app/profile/page.tsx:193`
  - **Risk / Exploit Path:**
    1. Onboarding claims `"An approval link will be sent"` (`OnboardingWizard.tsx:432`), but no email, token, or server record is ever created.
    2. Anyone on the browser can navigate to `/parent-approval` and click `Confirm & Approve Account` (`handleApprove`, lines 40-49), setting `status: 'APPROVED'` in `localStorage` (`courtedge-profile`).
    3. Any minor can edit `localStorage` directly or click `Edit Profile` (`src/app/profile/page.tsx:193`) and change `age` to `>= 18` (`profileStore.ts:32` sets `isMinor: false`, erasing `parentConsent`).
    4. `parentEmail` only checks `parentEmail.trim().length === 0` (`OnboardingWizard.tsx:191`)—no syntax check or check preventing self-email entry.
    5. Under **COPPA (<13)**, `OnboardingWizard.tsx:376` (`min={5}`) collects PII (`name`, `age`, exact `lat`/`lng`, `parentEmail`) and fires third-party Nominatim/GPS requests *before* obtaining VPC. There is no distinction between `<13` (COPPA), `<13–16` (GDPR-K by jurisdiction), and `<18` (junior recruiting/SafeSport policies).
  - **Remediation:** Move consent state server-side behind authenticated Parent accounts; collect age gate prior to PII; block `<13` data collection/third-party calls until VPC completes; enforce server-generated single-use SHA-256-hashed consent tokens; lock DOB/age changes behind verified re-auth/parent approval.

- **[HIGH] `publicNameDisplay` & `locationProcessing` Flags Unenforced Across App** — `src/models/types.ts:27, 29`, `src/app/live-view/[matchId]/page.tsx:111-112, 139-141`, `src/components/gametime/ScoringInterface.tsx:310-311, 717-720, 967`
  - **Risk / Exploit Path:** Even if a parent disables `publicNameDisplay` or `locationProcessing`, no component reads those flags. Minor full names propagate unredacted into `MatchSetup`, `DBMatch`, `BroadcastChannel` (`SYNC_STATE`), `/live-view/[matchId]` spectator views, and `GuestMatchTransferUI` email teaser payloads.
  - **Remediation:** Introduce a central privacy DTO helper (`formatDisplayName(profile, viewerRole)`) returning `First Name + Last Initial` whenever `isMinor && (!approved || !publicNameDisplay)`. Gate geolocation/location storage on `locationProcessing === true`.

- **[MEDIUM] Stale `useCallback` Dependency on Minor Consent Gate** — `src/components/profile/OnboardingWizard.tsx:187-202`
  - **Risk / Exploit Path:** `canProceed` omits `location`, `isMinor`, and `parentEmail` from its dependency array (`line 202`), causing Step 0 validation to evaluate stale `location`/`parentEmail` state when advancing.
  - **Remediation:** Add `location`, `isMinor`, `parentEmail` to `canProceed` deps and validate email format.

---

### B. API Security (`/api/share/teaser/route.ts`)

- **[HIGH] Unauthenticated Spam / Phishing Relay & Malformed Input 500** — `src/app/api/share/teaser/route.ts:8-18, 46-54`
  - **Risk / Exploit Path:** Zero authentication, zero CSRF/Origin check, zero rate-limiting or CAPTCHA. Validation is `if (!email || !email.includes("@"))` (`line 13`): passing a JSON array `{"email": ["@"]}` passes `.includes("@")` then crashes `.toLowerCase()` (`line 21`) with a 500; passing newline/header characters (`\r\nBcc:...`) risks SMTP header injection if passed to a mailer; `matchSummary` (`line 11`) has zero schema/type/length/HTML validation—allowing arbitrary attacker text/links inside future emails and allowing an attacker to pre-burn a victim's 1-time complimentary teaser (`LIMIT_EXCEEDED`).
  - **Remediation:** Validate `body` with strict Zod schema (`z.string().email().max(254)`, no CR/LF, strict `matchSummary` field lengths & HTML escaping); require authenticated session or Turnstile/hCaptcha + distributed per-IP/per-recipient rate limiting.

- **[HIGH] Plaintext Minor/Player PII Logged to Console (`console.log`)** — `src/app/api/share/teaser/route.ts:47-48, 57`
  - **Risk / Exploit Path:** Despite hashing `emailHash` at line 22, lines 47-48 log raw `normalizedEmail` and `JSON.stringify(matchSummary)` (player/opponent names) directly to stdout/cloud logs, plus raw `error` at line 57—leaking PII into log retention pipelines and enabling log-forging.
  - **Remediation:** Remove plaintext `normalizedEmail` and `matchSummary` from logs; log only `emailHash` prefix and anonymized error codes.

- **[MEDIUM] Volatile In-Memory `Set` Limit Bypass, Unbounded Memory DoS & Email Enumeration** — `src/app/api/share/teaser/route.ts:6, 25-37`
  - **Risk / Exploit Path:** `mockEmailLogDb = new Set<string>()` resets on restart/redeploy, is per-instance (bypassed across serverless workers), and grows without bound/TTL (heap exhaustion DoS via random `@` strings). Returning `429 LIMIT_EXCEEDED` (`lines 27-33`) exposes an **email enumeration oracle** confirming whether a player already received a teaser.
  - **Remediation:** Move dedupe/rate-limits to persistent indexed storage (Postgres/Redis with TTL/eviction), canonicalize email safely, and return uniform responses to unauthenticated callers where enumeration is sensitive.

---

### C. Live Scoring, Spectator Links, QR Codes, Cross-Tab Sync & Match Claim

- **[CRITICAL] Always-True / Client-Bypassable Token Auth on `/live-score` & `/live-view`** — `src/app/live-score/[matchId]/page.tsx:24-28`, `src/app/live-view/[matchId]/page.tsx:16, 19, 30-38`, `src/components/share/MatchShareModal.tsx:19, 28-29`, `src/components/gametime/ScoringInterface.tsx:1232-1236`
  - **Risk / Exploit Path:**
    1. `LiveScorePage` checks `if (!token || token.length > 0)` (`line 24`) — a tautology that evaluates `true` for missing, empty, or arbitrary tokens, granting `role="CO_SCORER"` to anyone visiting `/live-score/<matchId>`.
    2. `LiveViewPage` initializes `isAuthorized` to `true` (`line 19`) and trusts the client query param `?access=` (`lines 30-38`): removing `&access=approved` bypasses the gate entirely, and even with `&access=approved`, any non-empty `?token=x` passes.
    3. `ScoringInterface.tsx:1232-1236` omits the `token` prop when rendering `<MatchShareModal>`, falling back to the hardcoded static default `token = "live_token"` (`MatchShareModal.tsx:19`).
    4. Tokens are placed in URL query strings (`?token=...`), risking exposure in browser history, server logs, screenshots, and `Referer` headers.
  - **Remediation:** Issue CSPRNG 256-bit match capability tokens server-side (stored hashed with TTL and bound to `matchId` + `role` + `accessMode`), validate via `POST` / server session exchange (`Set-Cookie` HttpOnly) or URL `#fragment` cleared via `history.replaceState`, and never inspect client-supplied `?access=` to decide authorization.

- **[CRITICAL] Client-Enforced Role Guardrails & Unauthenticated `BroadcastChannel` Injection + Temp Scorer Scope Leakage** — `src/components/gametime/ScoringInterface.tsx:794-796, 884-907, 954-1068, 1175`, `src/stores/matchStore.ts:520-543, 1021-1050`, `src/app/live-view/[matchId]/page.tsx:55-78`, `src/app/layout.tsx:22-24`, `src/app/gametime/page.tsx:35`
  - **Risk / Exploit Path:**
    1. `ScoringInterface` enforces `CO_SCORER` restrictions (`END_MATCH`/`SUSPEND_MATCH` approval modal) purely in UI state; `switchServer`, `manualChangeEnds`, `saveGameNote`, `saveMatchNote`, and `<MatchShareModal>` (`role !== 'OBSERVER'` at line 1175) remain accessible to `CO_SCORER`.
    2. On `BroadcastChannel('courtedge-live-score-${matchId}')`, `PRIMARY` (`ScoringInterface.tsx:1004-1023`) executes `OBSERVER_CONFIRM_POINT` and `OBSERVER_UNDO_POINT` from *any* sender on that origin—including read-only `/live-view/[matchId]` spectator tabs—without verifying sender identity/role or payload shape. `SYNC_STATE` consumers (`ScoringInterface.tsx:1032-1051`, `live-view/[matchId]/page.tsx:58-78`) also overwrite Zustand state without runtime schema validation.
    3. **PRD §13 Violation:** `/live-score/[matchId]` and `/live-view/[matchId]` render inside `RootLayout` (`src/app/layout.tsx:22-24`), exposing full app navigation (`/data`, `/profile`, `/gametime`, `/learn`) and same-origin `localStorage`/`CourtEdgeDB` IndexedDB (`gametime/page.tsx:35` loads all suspended matches). On a shared/same browser or future multi-user sync, a temporary scorer can access historical matches and minor profile PII.
  - **Remediation:** Enforce role permissions and match-scoped ACLs on the backend/realtime channel; validate all cross-tab/realtime messages with Zod schemas and sender capability tags; isolate `/live-score` and `/live-view` into a minimal route group layout without profile/history navigation or shared local PII hydration.

- **[HIGH] Weak `Math.random()` Match Claim Codes & Future IDOR / Broken Redirect** — `src/components/gametime/GuestMatchTransferUI.tsx:32, 75, 103`, `src/app/claim-match/page.tsx:14-41`, `src/app/dashboard/match/[matchId]/page.tsx:6-29`
  - **Risk / Exploit Path:** `GuestMatchTransferUI.tsx:32` generates 6-character claim codes with non-cryptographic `Math.random().toString(36).substring(2, 8).toUpperCase()` (~31 bits, predictable PRNG). Once backed by `/api/matches/claim` (`claim-match/page.tsx:29`), without CSPRNG codes/rate limiting/attempt lockouts, attackers can brute-force active codes and hijack another player's match (IDOR). `claim-match/page.tsx:34` also redirects to non-existent `/dashboard`. Similarly, `DashboardMatchPage` (`src/app/dashboard/match/[matchId]/page.tsx:15`) shows placeholder direct `doc(db, "matches", matchId)` lookup without ownership/coach-link verification (classic IDOR if deployed as-is).
  - **Remediation:** Generate claim tokens server-side with `crypto.randomBytes` (high-entropy QR token + rate-limited/locked short code with short TTL, single-use atomic claim), require authenticated claiming user (plus parent check if minor), and enforce DAL ownership/RBAC on `/dashboard/match/[matchId]`.

- **[MEDIUM] URL Parameter Smuggling in Share Links (Current XSS Baseline Clean)** — `src/components/share/MatchShareModal.tsx:28-29`, `src/components/share/MatchShareQR.tsx:17`, `src/app/live-view/[matchId]/page.tsx:53`
  - **Risk / Exploit Path:** Codebase currently has **zero** `dangerouslySetInnerHTML`, `innerHTML`, `eval()`, or `new Function()` sinks; React 19 escapes JSX strings (`opponentName`, `MatchNote.text`, `Observation.note`). However, `MatchShareModal.tsx:28-29` and `MatchShareQR.tsx:17` interpolate `matchId` and `token` into URLs without `encodeURIComponent(...)`, enabling query-parameter injection if non-UUID strings reach props; `LiveViewPage` passes unvalidated `matchId` directly to `recoverActiveMatch` and `BroadcastChannel`.
  - **Remediation:** Validate `matchId` as UUID v4/v7 at route boundaries and wrap interpolated URL params in `encodeURIComponent`.

---

### D. Third-Party Network Calls, Geolocation & Voice Input

- **[HIGH] Unconsented Third-Party Leak & Pinpoint GPS Storage (`GlobalCitySearch.tsx`)** — `src/components/profile/GlobalCitySearch.tsx:43-48, 86-107`
  - **Risk / Exploit Path:**
    1. City autocomplete directly fetches `https://nominatim.openstreetmap.org/search` (`line 44`) from the client, leaking IP, browser fingerprint, and search input—even for unconsented minors during Step 1 onboarding. Also violates Nominatim's Usage Policy (no heavy client autocomplete, missing app `User-Agent`, lacks `res.ok` check and `AbortController`).
    2. `handleGpsDetect` (`lines 86-106`) calls `navigator.geolocation.getCurrentPosition` without coarse accuracy flags, sends exact GPS coordinates to Nominatim `/reverse` (`line 91`), and persists **unrounded raw `latitude`/`longitude`** (`lines 102-103`) into `LocationData` (`localStorage`). Violates PRD §§8 & 52 ("Location should collect only the precision necessary...").
  - **Remediation:** Proxy geocoding through a rate-limited backend route with caching; gate GPS button behind explicit consent (`locationProcessing === true` and VPC for minors); round/truncate stored coordinates to city-centroid precision (~0.1°) or store only `cityName`/`country` IDs.

- **[MEDIUM] Web Speech API Cloud Audio Transmission Without Privacy Disclosure (`useSpeechToText.ts`, `ScoringInterface.tsx`)** — `src/hooks/useSpeechToText.ts:97-146`, `src/components/gametime/ScoringInterface.tsx:87-187`
  - **Risk / Exploit Path:** Both hooks use browser `SpeechRecognition`/`webkitSpeechRecognition` with `continuous = true` and an automatic `onend` restart loop (`useSpeechToText.ts:129-143`, `ScoringInterface.tsx:130-141`). In Chrome/Edge/Safari, Web Speech API typically streams microphone audio to vendor cloud servers (Google/Apple). No privacy disclosure is shown before mic activation, and under COPPA (16 CFR § 312.2), audio containing a child's voice is protected personal information requiring VPC. (Note: `PointNoteInput` duplicates `useSpeechToText` logic.)
  - **Remediation:** Add clear courtside mic/cloud-transcription notice prior to activation, suppress/gate voice dictation for `<13` without VPC, cap continuous auto-restart timeout, and consolidate duplicate speech hooks.

---

### E. Client Storage, HTTP Security Headers & Dependencies

- **[HIGH] Missing HTTP Security Headers, CSP & Next.js Hardening** — `next.config.ts:1-7` (no `src/proxy.ts`)
  - **Risk / Exploit Path:** `next.config.ts` defines no security headers and leaves `poweredByHeader` enabled. Responses lack `Content-Security-Policy`, `frame-ancestors 'none'` / `X-Frame-Options: DENY` (clickjacking risk on `/parent-approval` and `/claim-match`), `Referrer-Policy: no-referrer` (query-string `?token=` leakage on outbound navigation), `Permissions-Policy` (camera/mic/geo scoping), `X-Content-Type-Options: nosniff`, and `Strict-Transport-Security`.
  - **Remediation:** Add baseline security headers + `poweredByHeader: false` in `next.config.ts` and implement nonce-based strict CSP in `src/proxy.ts` (Next.js 16 convention, per `node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md`), including `Permissions-Policy: camera=(), microphone=(self), geolocation=(self)` to technically enforce ADR-001's Computer Vision lock.

- **[MEDIUM] Unencrypted, Unpartitioned Client Storage & Misleading Sync UI** — `src/stores/profileStore.ts:62-64`, `src/lib/db.ts:66-94`, `src/stores/matchStore.ts:1235-1255`, `src/components/gametime/SyncIndicator.tsx:88`, `src/components/Navigation.tsx:41`
  - **Risk / Exploit Path:** `localStorage` (`courtedge-profile`) stores plaintext minor PII (`name`, `age`, `lat`/`lng`, `parentEmail`, `parentConsent`) manipulable by scripts/shared-device users. IndexedDB (`CourtEdgeDB`) has no `userId` partitioning (`gametime/page.tsx:35` surfaces all suspended matches across users on shared devices). Meanwhile `syncPendingMatches` (`matchStore.ts:1244-1245`) simulates cloud upload via `setTimeout` and sets `synced: 1` while UI displays `"All matches synced!"` (`SyncIndicator.tsx:88`), creating false confidence against local storage clearing.
  - **Remediation:** Scope IndexedDB and store keys by authenticated `userId` (clear sensitive PII on logout), store minimal client state, and accurately label local-only persistence until real sync is deployed.

- **[LOW / INFO] Supply Chain & `npm.cmd audit` Offline Result** — `package.json`, `package-lock.json`
  - **Command Output:** `npm.cmd audit --json` exited with code `1`: `request to https://registry.npmjs.org/-/npm/v1/security/advisories/bulk failed, reason: getaddrinfo ENOTFOUND registry.npmjs.org`. Live CVE advisory verification could not run in the offline sandbox and **must be executed in CI / online environment prior to release**.
  - **Observed Inventory:** Lockfile shows 66 production dependencies (`next@16.3.6`, `react@19.2.8`, `react-dom@19.2.8`, `dexie@4.4.6`, `zustand@5.0.15`, `react-qr-code@2.2.0`, `qrcode-generator@2.0.4`, `lucide-react@1.48.0`, `sharp@0.35.5`, `nanoid@3.3.19`, `prop-types@15.8.1`), with zero CV/camera packages (ADR-001 compliant). Note `dexie`, `lucide-react`, `react-qr-code`, and `zustand` use `^` ranges in `package.json`—enforce `npm.cmd ci` + automated `npm audit --audit-level=high` in CI.

---

### Privacy & Compliance Check (Minors / PII / Storage)
- **COPPA (<13):** Non-compliant for cloud launch (no age gate separation, collects full name + exact GPS coords + triggers Nominatim requests before VPC, no FTC-approved VPC mechanism, voice dictation lacks `<13` gating/disclosure).
- **GDPR-K (<13–16) & PRD §§48, 49, 60:** Non-compliant (`ParentPermissions` default `true`; self-approval possible in browser; `publicNameDisplay` & `locationProcessing` unenforced; no data export/erasure flow or retention TTL).
- **Strategic Lock (ADR-001):** Compliant (no camera, pose, or video dependencies present).

---

## 2. Threat Model & Security Architecture Requirements for Commercialization

Before CourtEdge stores data in the cloud, enables cross-device QR scoring, launches coach dashboards, or accepts billing, the following architecture is mandatory:

1. **Authentication & `server-only` Data Access Layer (DAL):**
   - Implement server-backed auth (HttpOnly, Secure, `SameSite=Lax` cookies; MFA required for Parent & Admin roles).
   - Route all DB reads/writes through a `server-only` DAL + DB Row-Level Security (Postgres RLS / Firestore Rules), returning minimal DTOs (never passing raw DB rows or `process.env` to Client Components).

2. **RBAC / ABAC Matrix (Server-Enforced):**
   - **Player (Adult / Consented Minor):** Full access to own matches/goals/analytics; manages coach recommendation accept/decline; minor privacy/connection changes blocked without Parent approval.
   - **Parent / Guardian:** Cryptographically bound via verified `parent_links`; exclusive control over `ParentPermissions`, coach link approvals, recruiting opt-in (prohibited `<13`, off by default `<18`), export, and account deletion.
   - **Coach:** Read-only access strictly to linked players where `connection.status === 'ACTIVE'` AND (if minor) `parentConsent.status === 'APPROVED' && matchDataSharing === true`. Write scope limited to `CoachNote`/`Recommendation` (cannot alter profile/stats/match scores per PRD §47).
   - **Temp Scorer / Observer (PRD §13):** Server-issued opaque 256-bit capability token (stored SHA-256 hashed, short TTL matching match lifecycle, auto-revoked on completion) exchanged for a scoped HttpOnly session. Scoped strictly to `matchId`: can append observations/point proposals; **server rejects** `END_MATCH`/`SUSPEND_MATCH` unless backed by a `PRIMARY`-signed `ApprovalRequest` record; zero access to player history, goals, profile PII, or AI chat. Isolated minimal layout without app nav.
   - **Spectator:** Read-only DTO applying `publicNameDisplay` redaction (First Name + Last Initial) and omitting private notes/profile metadata.
   - **Admin:** MFA + hardware-key/RBAC for `/learn` lesson publishing (PRD §37); support access (PRD §50) requires time-boxed justification logging and hides minor PII by default.

3. **Verifiable Parental Consent (VPC) & Age-Tiered Compliance:**
   - Neutral age screen before PII collection.
   - Separate rulesets: **<13 (COPPA)** hard-blocks cloud PII, location, public visibility, recruiting, and voice-to-cloud until FTC-compliant VPC completes; **13–15 (GDPR-K / CPRA)** jurisdiction-aware opt-in; **16–17** private-by-default (`false` across all 4 toggles).
   - Single-use hashed parent email link (`24–48h` TTL) requiring separate authenticated Parent session (`parentEmail !== playerEmail`), storing immutable consent audit logs (who, when, method, permission snapshot, revocations).

4. **Cross-Device QR Scoring & Offline Sync Integrity:**
   - Replace `BroadcastChannel` with authenticated WebSockets/Realtime channels verifying match membership + role on every event; validate payloads server-side with Zod.
   - Partition IndexedDB by `userId`, use idempotent `clientMutationId` keys for offline replay, and flip `synced: 1` **only** after server 2xx commit.

5. **Data Export, Retention & Right-to-Erasure (GDPR Art. 17/20, COPPA § 312.6):**
   - Self-serve/parent-initiated full JSON/CSV export and cascading hard-delete across primary DB, search indexes, object stores, log references, and client storage.
   - Automated TTL purges: unclaimed guest matches (e.g., 7 days), expired teaser logs/claim tokens, and ended temp-scorer sessions.

6. **Location, Teaser API & AI Privacy Controls:**
   - Proxy city search via backend (`/api/locations/search`) with rate limits; never persist raw GPS coordinates (`lat`/`lng` rounded to city centroid or omitted).
   - Harden `/api/share/teaser` & `/api/matches/claim` with Turnstile/auth, Redis sliding-window rate limits, attempt lockouts, Zod validation, HTML-escaped templates, hashed log keys, and enumeration-safe responses.
   - **AI Prompt & PII Redaction (PRD §§ 27, 59, 61):** Strip `playerName`, `opponentName`, `parentEmail`, `location`, and exact `age` before LLM calls (use pseudonyms + age bracket); isolate untrusted `MatchNote.text`/`Observation.note`/voice transcripts in structured delimiters to mitigate prompt injection; enforce LLM vendor Zero-Data-Retention (ZDR) terms; filter outputs against medical/injury/diet/psychological diagnosis rules for minors.

7. **Commercial Billing & Platform Hardening:**
   - Outsource payment collection to Stripe Checkout/Portal (zero card PAN handling); verify webhooks via HMAC signature; enforce subscription entitlements in server DAL; require adult/parent payer for `<18` accounts.
   - Deploy `src/proxy.ts` nonce CSP + `next.config.ts` security headers including `Permissions-Policy: camera=()` (technical enforcement of ADR-001) and `Referrer-Policy: no-referrer`.
