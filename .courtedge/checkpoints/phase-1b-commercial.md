# Phase 1B commercial accounts

Opened November 28, 2026. CTO coordinates. The original starting state was clean `main` at `923dc42`, one local commit ahead of `origin/main`, with one checkout. The historical remote `feature/phase-1b` branch implements deferred live sharing and spectator access. Both resumptions preserved the commercial implementation already present in the working tree.

The Founder authorized scoped Supabase read-only inspection, local implementation and verification, and local commits. Hosted migrations require a separate approval after Security and Tech Lead sign-off. Public signup, external email delivery, real customer data, paid services, billing activation, deployment, pushes, Phase 3, social collaboration, and computer vision are excluded.

| Workstream | Owner and gates | State |
| --- | --- | --- |
| Architecture, threat model, migration and policy | CTO implements, Tech Lead and Security approve independently | Both approved exact SQL for the development project. Founder authorization and a write path are pending. |
| Registration, onboarding, profile, and settings | Frontend implements, Tech Lead, Security and QA review | Local UI and backend wired. Real provider test pending. |
| Account-scoped storage and match synchronization | Scoring Engine implements, Tech Lead and QA review, Security checks privacy | Local browser and PostgreSQL checks passed with synthetic data. Hosted transport test pending. |
| Privacy, export, deletion, and entitlements | CTO implements, Security and QA review | Database transitions and access controls verified locally. Mail, billing and deletion provider tests pending. |
| Verification and hosted-configuration checklist | CTO and QA | Setup documented and independent browser verification passed. |

Acceptance includes gated admission and verified identity, independent authorization at each database and route boundary, isolated local data, preservation of guest GameTime and My Tennis, retry-safe writes, truthful service availability, and final independent review. Next action is implementation on the existing verified baseline while checking MCP and local tool availability.

## Resumed scope and original approvals

Recovered the full Founder brief from the Codex chat “Build Phase 1B account platform” (`01a223d9-7664-7ae1-9ee6-9a48394ae2f5`). The clean baseline above describes the start of the interrupted session. The resumed checkout at `923dc42` includes its unstaged and untracked migrations, backend, UI and cache work. Continue in this checkout to retain that work. The new instruction explicitly includes real Stripe test-mode billing and functional email export delivery. Isolated test recipients and mail capture remain in scope. The brief authorizes verified local commits.

| Recovered requirement | Acceptance evidence needed |
| --- | --- |
| Supabase development integration | Project `twmhqsmzpwdgdlazdolw` read-only connectivity and actual grants, separate environment templates, private storage, owner-scoped RLS, indexes, database security regressions, backup/restore and retention guidance, reviewed official Supabase practices. Hosted migrations require independent Tech Lead and Security review and then explicit Founder authorization. |
| Identity, age and onboarding | Invitation-only development access, email/password across valid email providers, Google and secure linking, verification, recovery, scoped and global sign-out, expiration, admission throttles, duplicate identities and returning-user flow. Screen age before identity, keep under-13 registration closed and disclose assurance status. Prior Security review requires qualified review before real under-16 cloud collection. Existing adult-only test admission remains in place. Google authenticates an identity. Age is self-declared. |
| Account and professional profile | Verified identity, account status, optional experience, level, rating, hand, backhand, surface, playing/practice frequency, goals, improvement and scoring preferences. Precision Athletic account, tennis, membership, security, preferences and privacy sections. Verify mobile and desktop in both themes. |
| Hybrid storage | Supabase accounts, tennis graph, preferences, security, membership, entitlements, export/deletion records. Dexie remains local-first. Account changes must isolate persisted and in-memory records. No automatic guest imports. Synchronize new/edit/undo/notes/recovery with conflict detection, idempotency, and interruption recovery. Preserve GameTime and My Tennis. |
| Commercial membership | Server-controlled features, limits, renewal/status, comparison, upgrades/downgrades, cancellation, billing history and failed-payment recovery. Stripe-hosted test checkout/management, authenticated webhooks, idempotency, replay handling and reconciliation. Founder reserves final pricing/plan names. |
| Privacy and email | Independent portable export of own matches, sets, games, points, notes and performance statistics. Existing verified email only. Also support recoverable deletion with consequences, fresh authentication, random short-lived keyed-hash code, bounded resend/attempts, request binding, optional archive and temporary link, explicit final confirmation, cancellation of renewals, session revocation, scoped cloud/local erasure and confirmation email. Distinguish tennis profile removal from full deletion. Verification, reset and security notifications use isolated email fixtures pending external delivery authorization. |
| Engineering delivery | Approved architecture/threat model across auth, RLS, injection, CSRF/XSS/OAuth, sessions, abuse, shared devices, secrets, export/deletion, sync, membership and dependencies. Include independent reviews, full regression/Playwright matrix, review findings/remediation, working localhost preview, clear provider setup and Founder decisions, updated project status/roadmap and verified local commits. |

Original Tech Lead approved architecture for local implementation with controls for atomic matches, cache isolation, revocation and resumable deletion. Original Security conditionally approved synthetic local implementation only. Original Product approved the private invitation flow and an explicit unavailable state when membership queries fail. Its mail provider review covered Supabase SMTP, Resend and Postmark. These were preimplementation reviews. Effective hosted permissions and final code approvals remain open.

## November 29 recovery and review

- The earlier MCP OAuth session successfully queried the target as `supabase_read_only_user` with `transaction_read_only=on`. Migration history was empty, Auth and Storage existed, and `ce_private` was absent. The current session does not expose the connector. No reauthorization or hosted write was attempted.
- Recovered UI, private scoring/cache, and SQL. Completed the generic account POST route, standalone fixture email export, provider link continuation, Stripe sandbox checkout/portal/webhook reconciliation, and durable billing cancellation before account erasure.
- Security’s initial review held hosted approval for live provider sessions outlasting revocation, stale request retention, the unconfirmed signup crash window, price mismatches, and Stripe erasure proof. Remediations bind revocation to the provider session lifetime, prune requests in the worker, validate signup recovery provenance with a keyed marker, bind checkout to the selected price, and require a confirmed Stripe deletion in the same sandbox. A stale ambiguous Stripe reservation fails closed for operator reconciliation.
- Tech Lead and Security independently approved the exact four migrations. Verified SHA-256 prefixes in order are `87391108D693`, `13188F8998B4`, `C4C5ADFD05B3`, and `614C6AD7E346`. Independent local provider-navigation reproduction passed in Edge. Requested explicit Founder migration authorization. Read-only MCP cannot apply migrations.
- [Provider setup](../phase-1b-provider-setup.md) covers the isolated Supabase, Mailpit, Google OAuth, and Stripe sandbox configuration, verification, and rollback. Docker, Supabase CLI, Stripe CLI, and WSL were unavailable in the active checkout environment.
- Independent QA passed 14 Chromium tests, including the 10 existing regressions, both account themes and viewport checks, private encrypted cache, retry after a dropped response, second-context history restoration, and cross-account sign-out isolation. Private-court Playwright requests used intercepted synthetic responses. Evidence is under `test-results/qa-final`.
- The quick verification run passed 51 regression tests, lint, non-incremental TypeScript, and the source security scan. A standalone PGlite run passed all 11 SQL contract tests against synthetic provider tables. The npm audit reported zero vulnerabilities. Webpack produced all application routes.
- The final cache cleanup follow-up preserves a short-lived receipt until the browser acknowledges cleanup. Both private-court Chromium regressions passed again, including the acknowledgement assertion. The next hosted action requires a Founder response and a write-capable connection.

## Threat model

| Boundary | Controls and remaining evidence |
| --- | --- |
| Identity, age and abusive traffic | Invite HMAC, address binding, adult declaration, verified provider email and live session checks, bounded Origin-checked requests, throttling, signed short-lived recovery proof, and local-only mail recipients. Verify provider signup settings, password policy, redirect allowlist and Google identity linking in the pilot. |
| Account records and shared devices | Owner-scoped RLS and service-only RPCs, per-account encrypted browser data, atomic score mutations and outbox revision checks, guest isolation, no automatic import, session revocation and local cache cleanup. Validate cross-context upload, download, conflicts and disabled routes. |
| Exports and deletion | Private bucket, expiring one-use session-bound links and fragment handoff, verified recipient, fresh reauthentication, code retry limits, checked Stripe cancellation, resumable erasure lease, and confirmation through isolated mail. Provider backup and test inbox retention require operating procedures. |
| Billing and external navigation | Test credentials, verified fixture accounts, server allowlisted prices, signed webhook verification, Stripe reconciliation, durable checkout reservation, positive erasure confirmation and approved provider origins. Complete real sandbox testing after configuration. |

## Founder scope update at 6f48032

Removed age collection, self-declaration and adult-only access checks from cloud accounts. Invitation, verified identity, owner isolation, private defaults, synthetic data and existing guest junior safeguards remain in effect. Runtime configuration limits this pilot to loopback. [Provider setup and launch restrictions](../phase-1b-provider-setup.md) supersede earlier references to an adult-only pilot. The amended migrations supersede previously approved hashes and require fresh exact-revision review and Founder authorization.

Independent Architecture and Security approved the four revised SQL files, SHA-256 prefixes `EE9FBC8EE049`, `4EA1B00C5DFA`, `C4C5ADFD05B3`, and `1F82D471EA98`. Requested authorization for precisely those revisions on development project `twmhqsmzpwdgdlazdolw`. No hosted change occurred. This session exposes no Supabase tool and has no write credentials or local provider stack. Read-only OAuth success from the previous session is carried forward.

Quick verification passed 51 tests, lint, TypeScript and source security. An independent PostgreSQL fixture run passed all 11 database tests. Webpack production build passed. All 14 Chromium tests passed, including junior redaction and both private-court regressions. The enabled registration UI showed only invitation code, email and password at 375px in light theme and 1440px in dark theme with synthetic configuration and no provider requests. Real Google OAuth, Supabase Auth/Storage, Mailpit delivery and Stripe sandbox checks still require configured synthetic providers.
## Authorized hosted migration preflight

The Founder authorized the four independently reviewed revisions for development project `twmhqsmzpwdgdlazdolw`. Local SHA-256 values, in migration order, are:

- `EE9FBC8EE04985B660BE56DD98AA3141C26B5FE1C9B6C6E55B6762362A523359`
- `4EA1B00C5DFA66B18808B451B6D159A9857833047BB68DA945B3603BB0AA2323`
- `C4C5ADFD05B3A22CAD143BABCDCE54CE865E165B8383DFF7B8A80D156BB041C0`
- `1F82D471EA982335B2E22E67DF78A9793F8973F3455003040C71663774DE5C50`

All four full digests match the recorded independent review. Security rechecked transaction boundaries and fixed search paths. All 11 local PostgreSQL tests passed. The configured MCP URL is still restricted to the development project in read-only mode. Live MCP startup failed during OAuth refresh, so the previous empty history must be refreshed before any write. No hosted change occurred.

Use a temporary token scoped to the project with Project Settings Read, Database Read, and Migrations Read-write. The ignored local file is `.env.phase1b-migration`. Verify live project identity, migration history, provider schema, object collisions, and storage policy before submission. Use the migration endpoint for the exact checked bytes, verify the resulting ledger and access controls, and revoke the temporary token after use. Restore functional read-only MCP authentication without granting it write access.

## Hosted migration application

The scoped Management API returned project `twmhqsmzpwdgdlazdolw` as active and healthy. Read-only preflight found an empty ledger, all thirteen required provider columns and all three required database roles, Storage RLS enabled, and no CourtEdge object or export bucket collisions. Rehashed the four exact SQL artifacts immediately before submission.

| Local migration version | Hosted ledger version |
| --- | --- |
| `20261128000100` | `20261129233050` |
| `20261128000200` | `20261129233123` |
| `20261128000300` | `20261129233124` |
| `20261128000400` | `20261129233248` |

The fourth apply request returned HTTP 400 after the Stripe schema objects appeared. Security independently reviewed a history-only recovery. The hosted definitions matched the approved SQL in a local PostgreSQL fixture, including all four RPC bodies and grants, table columns, constraints, indexes, RLS and absence of custom policies or triggers. Recorded the fourth entry using the migration upsert endpoint without replaying SQL. Read the new entry back and confirmed its stored statement matches the approved file and the first three versions were preserved. Use the recorded mapping to reconcile future CLI workflows before any push.

Final read-only verification found four ledger entries, 17 RLS-enabled CourtEdge tables, the private 16 MiB export bucket, anonymous execution denied for every CourtEdge RPC, and service-only grants for sensitive mutations. The account table has no age or assurance columns. Notified the Founder that the temporary token can be revoked and its local file deleted. The existing MCP configuration remained read-only throughout. OAuth was initiated to restore the connection and awaits browser consent. Real provider acceptance tests remain open.

## Independent hosted recheck and provider setup

Repeated the live metadata queries using the new project-scoped read-only token. The four mapped ledger entries matched and the fourth stored SQL matched the approved file after line-ending and outer-boundary normalization. All 17 RLS tables, the private 16 MiB export bucket and restrictive policy, anonymous execution denial, the 14 service-only RPCs, and absence of age columns passed. Security independently reconciled the live evidence against the approved SQL. The Founder was notified that the read-only credential can be revoked and its file deleted.

The Windows Mailpit binary passed a real loopback send-and-capture test with a synthetic address. Created the ignored local app environment with a pinned development URL, Mailpit origin, and four independently generated local secrets. App fixture and hosted-account switches remain disabled pending runtime keys and verification that public Auth signup is disabled. Google and Stripe acceptance follow the email-account flow.

## Hosted application connectivity

Verified the pinned project's Auth settings with the configured publishable key. Public signup is disabled, email sign-in is enabled, and automatic confirmation is off. The dedicated server key read the private export bucket, and the anonymous publishable-key role was denied the account RPC. Enabled the local fixture switches and prepared two randomly named synthetic invitations. The Founder must insert their digests through the development SQL Editor because the app cannot expose or write the private invite table through PostgREST.

Before invitation testing, hardened identity provenance. The provider's signup-link generation can reuse an unconfirmed address. The registration flow now establishes the expected identity with explicit admin creation or an existing marker verified before link generation. The link must return the same provider ID and enrollment marker. Hosted account registration, cloud storage operations and cross-account tests await the invitation seed.

## Refreshed synthetic invitations

Regenerated two distinct synthetic fixture addresses and 32-byte invitation codes. The Git-ignored seed contains only the two corresponding keyed digests, addresses, and expiry two hours after execution. Verified the digests and executed the exact seed against the local PostgreSQL invitation table. Security independently verified that the file contains only the intended insert. Sent the Founder the development SQL Editor step. The hosted invite seed still awaits operator confirmation.

Started the verified Mailpit binary on loopback HTTP port 8025 and SMTP port 1025. Another process occupied port 3000, so started CourtEdge on loopback port 3214 with the app origin overridden for that process. The local registration route returned HTTP 200 with an invitation field and no age field. Use that exact origin for the next live acceptance run. Restart both loopback services if their sessions have ended.

## Live hosted email and sync acceptance

The Founder confirmed the reviewed seed executed on the development project. QA used isolated browser contexts, the real loopback app and Mailpit, and the hosted Supabase project. Both invitations admitted their correct synthetic accounts. Each received a real local verification email, was denied password login before confirmation, completed browser confirmation and display-name setup, then signed out and signed back in by password. Both accounts scored and received hosted sync write receipts. Direct exports contained each owner's match only, with one point and statistics. A fresh browser session received the expected owned match from the real sync endpoint and My Tennis loaded that history.

The fresh session rendered the restored match statistics. Guest history stayed separate and anonymous export returned 401. Fixture B could not consume fixture A's emailed export. Fixture A downloaded the expected hosted history and replay was denied. Password recovery changed the password through the real Supabase and Mailpit flow, revoked both prior sessions, rejected the old password and delivered a change notification. The new password restored the same match. QA kept test credentials in ignored local files and reported only result summaries.

Completed live deletion for fixture A. Wrong password and code were denied, the correct code arrived in Mailpit, and an optional archive was stored and read from the private hosted bucket. Fixture B could not consume A's link. Explicit confirmation erased the browser cache and immediately denied A's cloud access. After the two-minute archive cooldown the loopback worker processed the job and delivered completion mail. Narrow hosted checks confirmed the archive object, Auth identity and match row were gone. Fixture B still signed in and retained the same match for Google and Stripe sandbox acceptance.

Sent the Founder the Google test-client setup for the existing hosted development project and the exact loopback callback on port 3214. Public signup stays disabled. Keep synthetic fixture identities available for Google and Stripe acceptance.

## Google OAuth pilot

Confirmed the hosted Google provider is enabled and public signup remains disabled. QA signed into the retained synthetic account, started manual linking, and reached Google's real sign-in page. The observed redirect targeted the exact development Supabase callback and used email and profile scopes. The Founder must complete Google consent with the approved synthetic identity before QA can verify same-account ownership and returning sign-in.

Fixed OAuth cancellation routing and stale linking state. The callback now clears pending link intent on a provider error or a new ordinary sign-in. Link success requires the returned Google identity as well as the expected subject and active admitted account. Security independently approved the source changes. QA verified the cancellation redirect and cookie clearing.

DevOps downloaded and verified a portable Stripe CLI 1.55.17 for local sandbox event forwarding. Stripe sandbox keys, test prices and billing portal configuration remain pending.

## Independent Google registration

The Founder completed manual linking in regular Chrome after Google rejected automation. QA independently authenticated the retained fixture by password and verified both identities under the original Supabase Auth user. My Tennis, direct export and a narrow provider query agreed on the existing one-point record, whose timestamp predates linking. The earlier check did not retain a match UUID for a before-and-after comparison. Returning Google sign-in was requested separately in regular Chrome.

Added a separate, disabled-by-default Google registration option. A Google-purpose invitation reserves an exact email before the server creates an unconfirmed Auth placeholder with trusted enrollment metadata. The user supplies no password. The callback uses PKCE and signed browser intent, and the database grants a CourtEdge account only for the expected user, confirmed address, verified Google identity and live OAuth session. The password invitation path retains its existing verification. Supabase public signup remains closed. Live direct registration awaits approval of the additive migration, two fresh test invites, and a distinct controlled Google tester.

Architecture and Security independently approved migration `20261130000100_google_invitation.sql` (SHA-256 `4DDBD9C011898544A6CFFA49CC1837F15C7A86A5A47F4DAA01E76A47919EF247`). Requested Founder authorization for that exact revision on the development project. Live preflight must verify the existing ledger and required Auth catalog columns before application. No hosted changes were made. PostgreSQL passed 12 contracts, and the frontend browser check verified separate forms and the exact password-free Google payload on light mobile and dark desktop with provider requests intercepted.

The Founder authorized only the above migration on `twmhqsmzpwdgdlazdolw`. Recomputed its full SHA-256 and matched the reviewed file. Live Auth settings confirmed Google is the only enabled social provider, public signup is disabled, and email auto-confirmation is off. Requested a new short-lived project-scoped Management API token for catalog and ledger preflight, application, and verification. No authorized migration credential is present yet.

The temporary credential was supplied. Verified the exact healthy project, all four prior ledger entries, required Auth catalog columns, the migration owner's effective catalog privileges, invite table RLS and effective RPC grants. Applied only the approved migration. Supabase recorded hosted version `20261130213421`. The stored SQL matches the reviewed file after line-ending and outer-boundary normalization. The new purpose column defaults to password, the purpose constraint is validated, private RLS remains enabled, and all seven invitation RPCs are service-role only. The Founder was notified that the migration token can be revoked and its file deleted. The next step needs the exact email of a distinct controlled Google tester to prepare the Google-purpose invite.

The Founder confirmed token revocation and supplied the approved second Google tester address locally. Prepared separate Google and email/password invitations with HMAC digests and two-hour expiry from SQL execution. The exact Git-ignored seed SHA-256 is `a47a14e4644751a5e7f37b62b4cbb84e247a244e5d951f2b487ab1068d883ddc`. Local PostgreSQL readback matched both purposes, addresses, digests and expiry. Security approved the exact seed. Awaiting operator application before live registration tests.

The Founder applied the seed. With both registration methods enabled, QA observed the password invitation rejected on the Google route and then accepted by email registration. Cross-origin requests returned 403. Live Mailpit verification, password denial before confirmation, display-name setup and returning password login with the same profile passed in Chromium. No age inputs appeared. Security independently approved this evidence. The distinct Google fixture remains reserved for the Founder's manual regular-Chrome consent and a fresh returning Google login. Stripe sandbox acceptance remains pending.

The Founder completed direct Google registration and returning Google sign-in in regular Chrome, with the Test Player profile preserved. QA independently queried only the approved synthetic address. It resolved to one active CourtEdge row and the same verified Auth user with the matching Google identity and trusted enrollment marker. The account sign-in timestamp postdates admission. The provider identity timestamp did not separately identify the returning method, which was observed by the Founder. No browser cookies were accessed.

The Founder requested retirement of the original unused Google client secret. The regular Chrome sign-in route was ready. Instructed the Founder to confirm Supabase uses the replacement, disable only the original secret, and complete a fresh sign-out and Google sign-in before deleting the disabled secret. Stripe CLI is available, but the Stripe sandbox key, portal configuration, price IDs and webhook signing key are unset. Stripe acceptance will use the newer password-only synthetic fixture so the original linked fixture remains available.

The Founder confirmed the original Google secret was disabled, a fresh Google login succeeded, and the original was permanently deleted. The replacement remains active. Stripe sandbox configuration is next. Requested two active recurring test prices, a sandbox portal configured for plan changes and immediate cancellation, and a restricted test key. The loopback webhook listener will use separate sandbox authorization after the initial configuration is available.

## Stripe sandbox credential and configuration preflight

The restricted sandbox key read both configured active licensed monthly USD prices and their products, and listed subscriptions, customers, Checkout sessions and portal configurations. The unique active sandbox portal ID was saved to ignored local configuration. A Security-reviewed disposable probe created a sandbox customer and a portal session with that configuration and removed the customer. Checkout returned HTTP 400 because the sandbox lacks an account or business name. A second diagnostic confirmed the exact error and removed its disposable customer. No Checkout was completed. Stripe's portal API reported no allowed plan-switch prices, immediate cancellation, immediate invoice proration and end-of-period downgrade conditions. The two prices are on different products. The requested outcome is immediate prorated upgrades and end-of-period cancellations and downgrades.

Stripe CLI rejected listener initialization with the existing restricted app key. Leave app permissions scoped. The listener needs separate sandbox-only authorization. Billing acceptance is pending the correct sandbox business name, verified portal configuration and working loopback listener.

## US Stripe sandbox cutover

Founder supplied `acct_1UitavKEgGKOIjpz` as the expected target. Verify its identity and sandbox mode with a temporary restricted test credential before provider writes or environment rotation.

Read-only Stripe requests with the temporary restricted test credential succeeded. The account ID matched exactly and Stripe reported country `US`. Neither the API business name nor the Dashboard display name field returned an exact `CourtEdge` match. The product list was empty, so there was no object available to confirm `livemode=false` independently. Next Founder action is to confirm or set the public business display name in the selected sandbox. No provider writes or environment rotation occurred.

After the sandbox rename, Stripe returned an exact `CourtEdge` Dashboard display name, the expected account ID and country `US`. The separate public business name field is populated but differs. The catalog is still empty. Proceed with a sandbox price and a Checkout Session creation test to determine whether the account name resolves the previous provider error. Live activation remains out of scope.

The Founder reports creating the US CourtEdge sandbox. Its identity and mode await independent verification. The official Stripe Codex plugin was installed with `stripe agent setup --client codex --yes`. The official CLI tools extension is installed. The current chat has no exposed Stripe planner MCP tool. The CLI planner reached its authentication prerequisite and generated no plan. No provider settings or Stripe environment values were changed during this cutover check.

Architecture and Security reviewed the existing Checkout, portal, and webhook design against official guidance. Architecture flagged same-price Checkout retries that may replay a terminal session and ambiguous subscription reconciliation that can record a misleading canceled status. Track these through bounded remediation and regression review before billing acceptance. Verify owner mapping and queued erasure state before changing sandbox credentials.

## Billing reliability remediation and US sandbox verification

Recovered Codex's partial changes in `src/lib/account/billing.ts`, `supabase/migrations/20261206000100_stripe_reconciliation_conflict.sql`, `src/components/account/AccountWorkspace.tsx`, `tests/billing.test.mjs`, `tests/account-database.test.mjs`, and `.courtedge/phase-1b-provider-setup.md`.

Verified the US Stripe sandbox (`acct_1UitavKEgGKOIjpz`, country `US`, Dashboard display name `CourtEdge`) read-only with `.env.phase1b-stripe-bootstrap`: `CourtEdge Test Plus` (`prod_VlHsAqBvgJ8OjJ`, default price `price_1UjlIuKEgGKOIjpz8nZZ62Nt`, $5 USD/month) is active with `livemode=false`, duplicate `prod_VlI9HX7n7apWLY` is inactive, and no Pro product exists yet. Portal and customer endpoints returned 403 on the scoped bootstrap key as expected.

Independent Tech Lead, Security, and QA reviews of the recovered changes identified:
- `reconcile()` passed `'incomplete'` when active subscriptions were empty and passed `'test-membership'` for `past_due`/`unpaid`/`paused`/`incomplete` statuses.
- `reconcile()` used millisecond `Date.now()` without monotonic advancement, risking same-millisecond `refreshed_at < p_started` drops on webhook bursts.
- `startCheckout()` expired open sessions sequentially, risking 60s `ce_stripe_checkout_lease` overrun.
- `ce_stripe_reconciliation_conflict` deleted only `feature = 'test-membership'` instead of all entitlements for `account_id`.
- `billingWebhook()` needed a `try/catch` around `JSON.parse` and strict `event.type` validation, and `settings()` still accepted `sk_test_` alongside `rk_test_`.
- Test mocks needed realistic `/expire` non-open 400 rejection, `refreshed_at` ordering enforcement, and expanded Checkout/Portal/Webhook/SQL regression coverage.

Applied all fixes across `src/lib/account/billing.ts`, `supabase/migrations/20261206000100_stripe_reconciliation_conflict.sql`, `src/components/account/AccountWorkspace.tsx`, `tests/billing.test.mjs`, and `tests/account-database.test.mjs`.

Verified locally after final edits:
- `node --test tests/billing.test.mjs tests/account-database.test.mjs`: 21 passed, 0 failed.
- `npm.cmd run lint`: PASS (0 errors, 0 warnings).
- `tsc --noEmit --incremental false`: PASS (0 errors).
- `next build --webpack`: PASS (all routes built).
- `npm.cmd run security:check -- --require-build`: PASS (243 source/config files + build scanned, 0 violations).
- `git diff --check`: PASS.
- Pending migration `supabase/migrations/20261206000100_stripe_reconciliation_conflict.sql` SHA-256: `4F020E603E7B91128541ADB16B213E933765B3783D19D2A4D20EB6FBD2460287`.

Independent sign-offs completed on the final working tree:
- **Tech Lead:** `APPROVE` (verified exact migration SHA-256 `4F020E603E7B91128541ADB16B213E933765B3783D19D2A4D20EB6FBD2460287` and all architectural remediations).
- **Security:** `PASS` (0 open findings; verified fail-closed reconciliation, `rk_test_` key enforcement, webhook JSON/type validation, and fixture containment).
- **QA:** `PASS` (verified 21/21 billing/database tests, ESLint 0/0, TypeScript 0, webpack build, and post-build security scan; minor note to visually check `AccountWorkspace` `reconciliation_required` rendering during live Stripe sandbox acceptance).

> Historical next-action list from the earlier 001-only review; it is superseded by the December 6 recovery continuation below. Do not treat this as current migration approval or a request to create Stripe resources.

Next required actions (awaiting Founder at that historical checkpoint):
1. Authorize applying 6th migration `supabase/migrations/20261206000100_stripe_reconciliation_conflict.sql` (SHA-256 `4F020E603E7B91128541ADB16B213E933765B3783D19D2A4D20EB6FBD2460287`) to `twmhqsmzpwdgdlazdolw`.
2. Complete remaining US Stripe sandbox setup on `acct_1UitavKEgGKOIjpz`: create `CourtEdge Test Pro` ($10 USD/month), configure Customer Portal, issue scoped app key (`rk_test_...`), and configure Stripe CLI webhook listener for live acceptance testing.

## Recovered migration 002 and sandbox inventory — December 6, 2026

The interrupted recovery work added local migration `20261206000200_stripe_empty_subscription_cleanup.sql` and PGlite coverage for null-subscription cleanup. It also normalized expired active/trialing reconciliation to canceled in `src/lib/account/billing.ts` and cleared stale plan/renewal/cancel metadata for that caller shape. The focused follow-up adds account-row locking and mapping revalidation, explicit null-timestamp rejection, and transactional entitlement revocation/invalidation when an account becomes suspended or deleting. The migration's PL/pgSQL declaration syntax was corrected after Security review. Focused PGlite tests pass 16/16. Security returned `CONDITIONAL_PASS` and Tech Lead `APPROVE` for the exact local SQL/test patch; focused QA remains pending. Migration 002 SHA-256 is `A340F0F275EEA7AB69075D7876FE87B8AE22C7891EC7742DC01FBBB9F926F7B6`. No native PostgreSQL or hosted validation was run.

Read-only Stripe inventory confirmed the US test account `acct_1UitavKEgGKOIjpz`, active `CourtEdge Test Plus` product `prod_VlHsAqBvgJ8OjJ`, and active monthly default price `price_1UjlIuKEgGKOIjpz8nZZ62Nt` for $5 USD. An inactive Plus duplicate and an active duplicate $5 price were present. No Pro product or price was created. No customer, subscription, Checkout Session, Portal configuration or webhook resource was created during recovery.

The local `.env.local` `COURTEDGE_STRIPE_TEST_ENABLED=false` remains the billing activation guard. Migration 002, migration 001, provider activation and any hosted write remain outside the current authorization. Manual Stripe configuration is paused at the existing resource inventory; no additional product should be created until Founder setup choices are confirmed.

### Stripe Customer Portal API recheck

**Superseded by the US-key recheck below.** The earlier lookup used the prior app key. Do not treat its returned configuration ID as a US sandbox resource.

### Permanent US restricted key

The initial restricted-key pass added Accounts Read and successfully read the US account, Products, Prices and Subscriptions. This is superseded by the final-key permission report and live read-only check below; do not infer that the current key lacks the subsequently configured Customer, Checkout or Portal write scopes.

The final US-key read-only verification authenticated as `acct_1UitavKEgGKOIjpz` (country US), successfully read account, Products, Prices and Subscriptions, and received HTTP-successful Portal configuration list with zero results. Retrieving the previously stored Portal ID returned `resource_missing`. The complete US product/price lists contained two Plus products/prices and no Pro product; the two extra configured local price IDs were not found in the US account. This indicates the earlier Portal/price IDs were stale or from the prior sandbox, not a Portal read-permission failure. The ignored `.env.local` was corrected to keep billing disabled, retain only the verified Plus price, and clear the invalid Portal ID.

### 2026-12-06 manual continuation

The Founder selected a reusable existing Plus price and deferred Portal plan switching until a separate Pro price exists. The permanent US restricted app key is created and Accounts/Products/Prices/Subscriptions read and Customers/Checkout/Customer Portal write permissions were reported configured. Read operations were verified; write permissions were not exercised to avoid creating resources before acceptance gates. The ignored `.env.local` now contains one restricted-key definition (the previously effective, US-verified key), the verified Plus price only, and no Portal ID; billing remains disabled. The Stripe CLI was reported authenticated to the US sandbox and a loopback webhook listener was started with a local listener signing secret. `COURTEDGE_STRIPE_TEST_ENABLED` remains disabled. No hosted migration, Stripe write, customer, subscription, Checkout Session, Portal update or Pro product creation was performed.

The US account has no existing Portal configuration, so the prior Portal ID cannot be reused. Creating its first US Portal configuration and the missing Pro product/price are deferred until the Stage 4 migration and independent review gates pass, and the Founder approves those exact sandbox changes. Desired behavior: allow the verified Plus and future Pro monthly prices; immediate prorated upgrades; downgrade scheduled at period end; cancellation at period end; invoice history and payment method management as approved.

### Stripe Portal capability verification — documentation only

Stripe's current official [Customer Portal configuration guide](https://docs.stripe.com/customer-management/configure-portal) confirms the needed controls exist: immediate plan changes can be prorated; eligible downgrades can be scheduled for period end (Stripe attaches a Subscription Schedule, and only configured downgrade conditions qualify); cancellation may be set to period end; payment-method management and invoice history are supported. The [Portal Configuration API](https://docs.stripe.com/api/customer_portal/configurations/create) exposes the corresponding feature settings. This verifies product capability, not a particular account configuration. The US sandbox currently has no Portal configuration, and no configuration/resource was created. Acceptance must later verify the exact saved configuration and lifecycle on test subscriptions.

### Stripe-only recovery — 2026-12-06

Read-only verification against the configured restricted test key again confirmed US account `acct_1UitavKEgGKOIjpz`, active Plus product `prod_VlHsAqBvgJ8OjJ` and price `price_1UjlIuKEgGKOIjpz8nZZ62Nt` ($5 USD/month), plus one inactive duplicate Plus product. The account has no Pro product or Customer Portal configuration. The configured portal ID remains blank; billing remains disabled. No Stripe resources or hosted database objects were written.

The Stripe account API reports a populated public business name that does not match `CourtEdge`; the checkpoint records an earlier Checkout failure tied to the account/business name. The current machine has no Stripe CLI or webhook listener running, and the restricted key cannot read webhook endpoints (HTTP 403). The local webhook signing secret was not displayed. Complete sandbox acceptance therefore remains blocked on verifying the correct public business name and restoring an authorized loopback listener.

The development app configuration has a Supabase server key, but no Supabase CLI or PostgreSQL connection URL is available to inspect the remote migration ledger. Migrations `20261206000100` and `20261206000200` remain local and unapplied; their verified hashes are recorded above. No Founder approval to apply hosted SQL was given. Do not apply either migration or create another Stripe product until the required authorization is explicit.

Focused local verification: `node --test tests/billing.test.mjs tests/account-database.test.mjs` passed 25/25 (16 database, 9 billing), with one Node module-type performance warning. The tests use mocked provider calls and local PGlite; this is not live Stripe acceptance.

### Authorized Pro and portal setup — 2026-12-07

The Founder authorized one `CourtEdge Test Pro` product/price at $10 USD/month and a single sandbox portal configuration using the existing Plus price, while keeping billing disabled and prohibiting hosted database writes. The restricted app key's `POST /v1/products` request returned HTTP 403. A subsequent complete product-list read confirmed no Pro product was created and the existing Plus resources remain unchanged. No portal configuration or other Stripe resource was written. Do not broaden the permanent app key's catalog permissions for provisioning.

The Stripe test Products dashboard opens at sign-in in the integrated browser, so authenticated Dashboard access is required to create the Pro resource without expanding app-key permissions. After the Founder signs in, continue with the authorized product, recurring price, and portal setup; verify all saved settings through Stripe's API. Keep the billing activation flag false and do not touch hosted Supabase.

The authenticated Chrome tab was observed on the expected account `acct_1UitavKEgGKOIjpz` in test mode. Computer Use navigation was interrupted twice by active user input; the interruptions were respected and no Dashboard mutation occurred. The user must finish the Pro product creation manually or indicate when UI automation can safely resume.

### Stripe acceptance continuation — 2026-12-10

Read-only Stripe verification confirms the US sandbox and the Founder-created active `CourtEdge Test Pro` product `prod_VmnhNx7b3xsbjt`, default price `price_1UlE6MKEgGKOIjpzl79Rjeej` ($10 USD/month). The active Plus remains `prod_VlHsAqBvgJ8OjJ` / `price_1UjlIuKEgGKOIjpz8nZZ62Nt` ($5 USD/month); an inactive Plus duplicate is unchanged.

With the Founder’s explicit authorization, one test-mode Customer Portal configuration was created: `bpc_1UlECVKEgGKOIjpzzJHa9TXg`. Stripe read-back confirms it is active and test-only, with plan switching enabled, `always_invoice` proration, `decreasing_item_amount` end-of-period downgrade scheduling, and `at_period_end` cancellation. Stripe accepted the configuration request but did not retain the allowed product/price list; therefore Plus/Pro switching is not verified and the portal is not acceptance-ready. The configuration remains in Stripe, and no duplicate was created. `.env.local` still has a blank portal ID and only the Plus price configured; `COURTEDGE_STRIPE_TEST_ENABLED=false` remains unchanged. Do not enable billing until the allowed-plan mapping is fixed and local config is updated.

The test Products Dashboard was observed signed in to the correct US sandbox and displayed Pro at $10/month. Computer Use interactions with Chrome were interrupted by active user input, so no Dashboard edits were made. A Dashboard correction may be needed to add the two allowed subscription-update prices to the existing portal configuration.

`node --test tests/billing.test.mjs tests/account-database.test.mjs` passed 25/25 (16 database, 9 billing; 0 failed/skipped), with the existing Node module-type performance warning. These are local PGlite/mocked-provider tests, not a real sandbox payment or webhook acceptance.

Migration SHA-256 values rechecked: `20261206000100_stripe_reconciliation_conflict.sql` `4F020E603E7B91128541ADB16B213E933765B3783D19D2A4D20EB6FBD2460287`; `20261206000200_stripe_empty_subscription_cleanup.sql` `A340F0F275EEA7AB69075D7876FE87B8AE22C7891EC7742DC01FBBB9F926F7B6`. The migrations must run in that order. The recorded Tech Lead approval for 001 and Security `CONDITIONAL_PASS` plus Tech Lead `APPROVE` for 002 apply to the exact local SQL patch; focused QA for 002 was previously pending. Founder conditionally authorized applying these exact migrations only after project/ledger preflight and the QA gate. No remote migration ledger/DB connection is available, so no hosted write occurred; billing remains disabled.

The Founder reported the existing portal editor showed both active Plus and Pro plans already listed and plan switching enabled, with Save disabled because there were no pending changes. A fresh API read confirms the single active test portal, switching, proration, downgrade scheduling, and cancellation settings, but Stripe's response omits the optional `features.subscription_update.products` field. The plan list is therefore confirmed in Dashboard by the Founder, not independently enumerated in API read-back. The local ignored `.env.local` now contains the verified portal ID and both active test price IDs; the billing activation flag remains `false`. No customer, Checkout Session, subscription, webhook, or hosted database object was created.

The Founder’s approval is still required before either hosted migration is applied. Since there is no local database URL or Supabase CLI, first verify the live project and migration ledger through an approved connection; apply only migrations not already recorded, in order, and only after the required approval gates. The 25/25 focused local tests are not a hosted migration or payment acceptance.

The Founder later conditionally authorized those two exact migrations after remote project/ledger preflight and QA. A short-lived scoped Management API token was supplied locally in the ignored `.env.phase1b-migration`; its secret was never displayed. Read-only preflight verified project `twmhqsmzpwdgdlazdolw` is `ACTIVE_HEALTHY` in `us-east-1`; the hosted ledger contains the existing five entries through `20261130000100_google_invitation`, and neither target version is recorded. Read-only PostgreSQL preflight confirmed the expected account, membership, entitlement, and private Stripe mapping tables/columns, the existing service-protected update RPC, and no collision for the conflict RPC or lifecycle trigger/function. The expected existing status constraint is present for migration 001 to extend. No hosted SQL was run.

At the Founder's explicit request, one independent QA subagent reviewed only migration 002 and its focused account-database coverage. It returned `PASS` for the reviewed hash, migration ordering, input validation, mapping/account locking, entitlement cleanup, trigger behavior, security-definer configuration/service-only grants, and focused regression evidence. No files were edited by the reviewer.

The approved conditional application gates were then satisfied: project identity/status and hosted ledger were verified; the target migrations were absent; read-only schema preflight found the expected billing objects and no collision; exact local hashes matched; and the focused suite passed 25/25. The first Management API apply request for migration 001 returned HTTP 400. A read-only check showed no ledger entry, no extended status constraint, and no conflict RPC. One controlled retry also returned HTTP 400; the final read-only check again found five existing ledger entries, zero migration-001 entries, and unchanged schema. No migration 001 SQL was applied, and migration 002 was not attempted because ordering requires 001 first. Stop here rather than retry further or manually upsert migration history. Preserve the active temporary token until the Founder revokes it; the token file must then be removed. Stripe billing remains disabled.

The Founder confirmed revocation of the temporary Supabase token. Removed the ignored `.env.phase1b-migration` file locally and verified it is absent. `COURTEDGE_STRIPE_TEST_ENABLED=false` remains unchanged.

## Hosted Stripe migration retry — 2026-12-12

Applied the authorized Stripe reconciliation migrations to `twmhqsmzpwdgdlazdolw` via `POST /v1/projects/twmhqsmzpwdgdlazdolw/database/migrations` with outer `begin;` / `commit;` lines stripped (on-disk `.sql` files unchanged):

- `20261206000100_stripe_reconciliation_conflict`: **HTTP 200** (applied; submitted payload SHA-256 `119B247DE566F618B711A7DEA758065D85758A11B6436B5FA3A9FB11844E20C5`).
- `20261206000200_stripe_empty_subscription_cleanup`: **HTTP 400** via Management API (empty response body captured; submitted payload SHA-256 `C1CF717AD642EBEB1AC76F4F7158EA8129964302C400EF0BED8C632E46C6A880`), then subsequently **applied via the Supabase SQL Editor** and recorded in `supabase_migrations.schema_migrations`.

Deleted `.env.phase1b-migration` locally immediately after the API calls finished (`Test-Path` confirmed absent). `COURTEDGE_STRIPE_TEST_ENABLED=false` remains unchanged.

## End-to-end Stripe sandbox acceptance — 2026-12-12

With Founder authorization, set `COURTEDGE_STRIPE_TEST_ENABLED=true` in `.env.local`, synced `COURTEDGE_STRIPE_WEBHOOK_KEY` to `stripe listen`, and ran Next.js (`http://127.0.0.1:3214`) + `stripe listen` against US sandbox `acct_1UitavKEgGKOIjpz` and hosted Supabase `twmhqsmzpwdgdlazdolw` using a disposable synthetic `@example.test` account:

- **Checkout / Plus (`price_1UjlIuKEgGKOIjpz8nZZ62Nt`):** PASS — `POST /api/account/billing/checkout` returned Stripe Checkout navigation; live webhook provisioned `ce_memberships` (`active`, `CourtEdge Test Plus`) and `ce_entitlements` (`test-membership`).
- **Portal / Pro upgrade (`price_1UlE6MKEgGKOIjpzl79Rjeej`):** PASS — `POST /api/account/billing/portal` returned Stripe Billing Portal navigation; live `customer.subscription.updated` webhook updated `ce_memberships` to `CourtEdge Test Pro` and refreshed `ce_entitlements`.
- **End-of-period cancellation & deletion cleanup:** PASS — `cancel_at_period_end=true` propagated via webhook; `customer.subscription.deleted` reconciled `ce_memberships` to `canceled` (clearing `plan_label`, `renewal_at`, `cancel_at_period_end`, `provider_subscription_id`) and cleared `ce_entitlements` (0 rows, Migration 002).
- **Out-of-order / conflict idempotency:** PASS — stale `p_started` RPC was ignored; `ce_stripe_reconciliation_conflict` set `reconciliation_required` (Migration 001); older webhook replay was ignored by `refreshed_at` guard; current-timestamp `customer.subscription.deleted` replay reconciled idempotently.

Cleaned up the disposable Stripe customer and synthetic Supabase user, and stopped the temporary Next.js and `stripe listen` background processes. `.env.local` retains `COURTEDGE_STRIPE_TEST_ENABLED=true`.
