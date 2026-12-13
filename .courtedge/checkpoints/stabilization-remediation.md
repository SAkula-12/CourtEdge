# Stabilization and Remediation Phase

Opened December 6, 2026. CTO coordinates. Baseline commit: `03f5142` (`main`, clean working tree).

## Objective and Authorization

Founder-authorized controlled stabilization and remediation across Stages 1–6 based on the consolidated CTO operational audit:
- **Exclusions:** Computer Vision indefinitely locked (ADR-001). Phase 3, live sharing, and deferred features blocked. No security bypasses, weakened tests, discarded work, exposed credentials, unauthorized hosted DB writes, real payments, purchases, GitHub pushes, or public deployment.
- **Preserved Prior Work:** Commit `03f5142` (recovered Codex Phase 1B Stripe checkout replay & reconciliation conflict handling) and all Phase 1 / Phase 1B / Phase 2 baselines.

## Stage Progress

| Stage | Status | Owner(s) | Evidence / Notes |
| --- | --- | --- | --- |
| Stage 1: Baseline Recovery | ✅ Complete | CTO | Verified clean working tree at `03f5142`; reconciled `billing.ts` TS pass; reproduced Stage 2–4 defects in `matchStore.ts`, `careerMetrics.ts`, `PlayByPlayTimeline.tsx`, and `20261128000400_stripe_test.sql`. |
| Stage 2: Scoring & Data Integrity | ✅ Complete | `courtedge-scoring-engine` (writer); `courtedge-qa` (`PASS`) + `courtedge-tech-lead` (`APPROVE`) | Fixed set-tiebreak undo, decision-boundary undo, natural completion `winner`/`completionReason`, `recoverActiveMatch()` 2-1 compatibility, post-forfeit undo, `role !== 'PRIMARY'` guards, and transactional note/server/suspend writes. `tests/scoring.test.mjs`: 16/16 passed; `tsc` 0 errors; `eslint` 0/0. |
| Stage 3: Analytics & Synchronization | ⚠️ Conditional | Data & Analytics; `courtedge-tech-lead` (`APPROVE` for the exact local analytics/UI delta); focused QA pending | Trend badges now follow the approved 40-point/two-match and z/effect gates, with gate-specific neutral copy. Analytics tests pass 21/21. Account history sync is mounted at `/api/account/sync`; the separate HIGH VPC blocker remains open for minor-associated records. The live-scoring `SYNC_STATE` receiver remains absent. |
| Stage 4: Stripe & Phase 1B | 🔄 In Progress | CTO (`billing.ts`, local migrations, tests); Security `CONDITIONAL_PASS`, Tech Lead `APPROVE` for exact local patch, focused QA pending | Migration 002 locks and revalidates the Stripe mapping, rejects null `p_started`, and revokes/invalidate grants on suspended/deleting transitions. PGlite account/database suite passes 16/16. Migration is local and unapplied; native PostgreSQL/hosted behavior and recovery remain unverified. |
| Stage 5: Security & Engineering Quality | 🔄 In Progress | CTO with frontend/security/QA gates | Prior visual and accessibility work is preserved; exact final security, accessibility, design-system, documentation and original-audit reconciliation still require acceptance evidence. |
| Stage 6: Independent Acceptance | ⬜ Pending | `courtedge-qa`, `courtedge-devops`, `courtedge-tech-lead`, `courtedge-security` | Full verification suite, independent reviews, manual/unsandboxed check log, final checkpoint closure. |

## Recovered State and Remaining Action

Stage 1, Stage 2 implementation and Stage 3 implementation are present in the worktree; inherited historical approvals are not sufficient to close the current recovered delta.

Historical local verification before the final lockfile and remediation changes:
- `npm.cmd test`: 73/73 passed after the final pending-Checkout reconciliation regression.
- `npx.cmd tsc --noEmit --incremental false`: passed.
- `npm.cmd run lint`: 0 errors / 0 warnings.
- `npm.cmd run security:check`: 245 source/config files scanned, 0 violations.
- `npx.cmd next build --webpack`: passed.
- `npm.cmd run test:smoke`: 14/14 Chromium tests passed after Playwright account-mode isolation was added.
- `git diff --check`: passed.
- `npm.cmd audit --audit-level=high`: 2 vulnerabilities (1 critical, 1 low) were present before the separately authorized targeted dependency update.

## Follow-up — dependency remediation authorization

The Founder now explicitly authorized targeted remediation of the dependency audit findings. Current audit evidence:
- `cross-spawn@7.0.6`, transitive dev dependency of ESLint (`eslint` requests `^7.0.6`); advisories cover 7.0.0–7.1.0, with fixes available.
- `minimatch@11.0.9`, nested under `@typescript-eslint/typescript-estree@8.74.0`; advisory covers 11.0.6–11.0.9, with fixes available.
- Neither is a direct runtime dependency. Exploitability depends on untrusted input reaching vulnerable matcher or Windows spawn behavior in a process context; no vulnerable application request path has been identified. Security specialist to validate this conclusion.
- DevOps owns only compatible package-lock remediation; do not make manifest or major-version changes unless the registry constraints require them and the Founder approves.
- Acceptance: fresh lockfile install/tree, `npm audit --audit-level=high` clean, full tests/lint/types/build, and independent Security + QA confirmation.

Stage 3 independent review found synchronization hardening and a stale Next Action. The sync validator now bounds numeric fields, text names and set items. It remains an unmounted validation helper until an actual sync receiver is restored.

Stage 4 implementation includes the recovered reconciliation fixes and migration `20261206000200_stripe_empty_subscription_cleanup.sql`. Current remediations normalize expired active/trialing subscriptions to canceled and clear stale plan/renewal/cancel fields. Completed Checkouts without a visible subscription now fail closed as reconciliation pending instead of creating a replacement session. Independent Security review found replay/concurrency and exact-hosted compatibility concerns that require follow-up. Independent approval is not recorded until QA, Security and Tech Lead reviews explicitly pass the exact final diff.

US sandbox inventory was read-only: account `acct_1UitavKEgGKOIjpz` is US/test mode, active CourtEdge Test Plus product is `prod_VlHsAqBvgJ8OjJ`, verified active default monthly price is `price_1UjlIuKEgGKOIjpz8nZZ62Nt`, and an older inactive Plus duplicate plus active duplicate price remain. No Pro product was created and no provider write occurred. Local billing remains disabled.

Next authorized action:
1. Complete exact-diff independent Stage 3/4 reviews and reconcile all review findings.
2. Complete remaining Stage 5 security/documentation/accessibility work.
3. Run Stage 6 acceptance only after independent gates pass.
4. Do not apply migration 002 or 001 to hosted Supabase without separate Founder authorization.
5. Do not enable Stripe billing or create Stripe resources until the Founder completes manual configuration and approves activation.

## Recovery continuation — December 6, 2026

The targeted dependency update changed only the two authorized lockfile entries: `cross-spawn` 7.0.6 → 7.1.2 and nested `minimatch` 11.0.9 → 11.0.10. `npm ci` completed from the lockfile and its own audit found zero vulnerabilities. Subsequent full-tree and production-only `npm audit --audit-level=low` both returned zero vulnerabilities. `npm ls --all cross-spawn minimatch` confirmed the fixed packages remain dev-only. Initial independent Security/QA lockfile reviews requested changes because their offline audit output lacked advisory evidence and they could not run a clean install; provide this exact evidence for their final disposition rather than claiming their earlier reviews passed.

The clean install first failed because the local Next dev server on port 3214 held a native dependency file. The Founder approved stopping that specific server process tree; the successful `npm ci` then restored all 379 packages. The dev server was not restarted. No source or lockfile changes were discarded.

The latest independent Tech Lead review assessed Stage 3 as conditional pass only while sync remains unmounted and requested changes on Stage 4 because membership `provider_customer_id` could diverge from the private Stripe customer mapping. Migration `20261206000200` now updates this provenance on membership conflict, and `tests/account-database.test.mjs` covers a privileged mapping replacement. The focused PGlite suite passed 13/13 after this change. QA, Security and Tech Lead must re-review the exact updated SQL/test diff; earlier dispositions do not approve it.

Current test state after dependency restoration: full suite, TypeScript, lint, source/build security scan, production webpack build, Chromium smoke and exact-final-diff independent reviews have not yet completed. A prior test attempt failed during clean-install interruption and does not count as acceptance evidence.

The US Stripe recheck confirmed the restricted key identifies the intended US test account. The Portal configuration list returned zero items, retrieval of the prior locally stored Portal ID returned `resource_missing`, and two extra configured local price IDs were absent from this account. `.env.local` now has the invalid Portal ID cleared, retains only the verified Plus price, and remains billing-disabled. No Stripe resources or hosted migrations were changed.

Migration status and approval: local `20261206000100_stripe_reconciliation_conflict.sql` precedes local `20261206000200_stripe_empty_subscription_cleanup.sql`; both remain unapplied to hosted Supabase. The most recent recorded hosted ledger included the four original commercial migrations plus the separately authorized invitation-purpose migration. Do not reuse the historical approval for migration 001: prepare a new exact request for both pending migrations (ordered 001 then 002) only after fresh PGlite/full-suite checks and explicit Security, Tech Lead and QA acceptance. Include current hashes, hosted identity/ledger preflight, entitlement/RLS/grant evidence, and a reviewed recovery path. No migration write credential is authorized or present.

Stage 6 remains open. Do not claim stabilization or Phase 1B complete. Keep billing disabled, do not create the missing US Portal configuration or Pro product until separately approved, and preserve the permanent CV/Phase 3 locks.

### Founder-directed focused remediation — December 6, 2026

The Founder authorized the following local fixes within the existing stabilization scope:
- Serialize Stripe entitlement reconciliation with account-state transitions and ensure transitions to `suspended` or `deleting` revoke existing entitlements and prevent stale membership grants from becoming visible after reactivation.
- Reject a null `p_started` timestamp in `ce_stripe_update`.
- Restore Stage 3 trend-badge thresholds to the approved measurement contract: at least 40 logged points and 2 matches in each comparison window, plus the documented significance and effect-size gates.

The previously disclosed HIGH guardian-consent/VPC issue in `/api/account/sync` remains a public-release blocker and is explicitly out of scope for this remediation. Do not broaden sync or consent architecture. No hosted database changes, Stripe writes, billing activation, resource creation, push, or deployment are authorized.

Independent re-review baseline: the latest local Stage 6 QA run passed 74 tests, TypeScript, lint, source/build security scans, both dependency audits, webpack build, Chromium 15/15, and diff checks. Security returned CONDITIONAL_PASS on the current migration patch because the account-state read was unlocked and inactive-account transitions did not revoke entitlements. Tech Lead returned REQUEST_CHANGES for those lifecycle issues, the missing null timestamp guard, and Stage 3 trend thresholds below the approved contract. These prior broad checks remain evidence for unchanged surfaces; this follow-up will use focused regression tests and exact-diff independent reviews rather than repeat unrelated audits.

File ownership and acceptance:
- CTO owns `supabase/migrations/20261206000200_stripe_empty_subscription_cleanup.sql` and `tests/account-database.test.mjs`.
- Data & Analytics owns `src/lib/analytics/careerMetrics.ts` and `tests/analytics.test.mjs`.
- Security, Tech Lead, and QA provide independent focused reviews after both writers' diffs stabilize.
- Acceptance requires PGlite regressions for null timestamps, both serialized lifecycle orderings, revocation on non-active state transition and safe reactivation; analytics regressions for below/at the contract gate and preserved significance/effect-size behavior; focused test results; exact-diff independent dispositions; and updated migration hash.

Implementation update: migration 002 now locks the linked account before refreshing/revalidating its Stripe mapping, rejects a null `p_started` with SQLSTATE `22004`, and installs an account-state trigger that clears entitlements and moves active/trialing membership metadata to `reconciliation_required` on suspension/deletion. PGlite regressions cover both serialized lifecycle orderings, preserving provider IDs and preventing stale grants after reactivation; the null-timestamp case verifies no mutation. `node --test tests/account-database.test.mjs` passes 16/16.

The Security follow-up found that the original replacement function repeated `DECLARE` before each variable; this was corrected to one declaration section. PGlite accepted the prior form, so its successful migration execution did not prove native PostgreSQL grammar; no local `psql` executable is available, and hosted application remains prohibited. Security re-reviewed the corrected exact file as `CONDITIONAL_PASS`, with no remaining concrete findings.

Data & Analytics implemented the approved 40-point/two-match trend gate with the existing significance/effect-size thresholds. The dependent Trends UI copy now distinguishes a below-sample-gate window from a gate-passing non-significant result. `node --test tests/analytics.test.mjs` passes 21/21. Tech Lead approved the exact Stage 3 analytics/UI delta and the exact local Stage 4 migration/test delta; its mapping-race concern was closed after review of the locking `UPDATE ... RETURNING` semantics. Focused QA is still running; broad Stage 6 audits/build/browser results are not repeated.

Current migration 002 SHA-256: `A340F0F275EEA7AB69075D7876FE87B8AE22C7891EC7742DC01FBBB9F926F7B6`. Next action: record focused QA's exact test/type/lint/diff results, inspect the final diff, and continue the separately gated Stripe sandbox setup. Hosted migrations remain unapplied; the Founder must separately authorize any hosted migration or billing activation.

### Stage 5 UI/UX remediation — final specialist re-review pending

The independent UI/UX review requested four bounded GameTime fixes: quick-tag touch targets below 44px; low-contrast hard-coded court-side badge colors in light theme; timeline loading and database errors presented as empty history; and note-save confirmation without live-status semantics. The Frontend specialist implemented 44px quick tags, semantic court-side tokens, loading/empty/error/retry timeline states with stale-request protection, and a polite live status for note-save feedback. Note input limits match the existing 4,000-character store sanitization. No scoring transport or new product behavior was authorized. The Frontend specialist reports QA `PASS` and Tech Lead `APPROVE` on its final Stage 5 diff; a final UI/UX re-review remains to be recorded.

Current local verification: full `npm.cmd test` passed **73/73**; TypeScript passed; ESLint passed with 0 errors/0 warnings; source security scan passed (245 files, 0 violations); both full and production-only low-threshold dependency audits reported zero vulnerabilities; webpack production build passed; post-build security scan passed (245 files, 0 violations); and Chromium Playwright smoke passed **15/15**. The production preview on `/gametime` had no horizontal overflow at 375, 390, 768, 1024, or 1440px in both themes. Quick-tag height measured 44px. A screen-reader, outdoor-light, and physical-device audit was not performed. The preview server was stopped and port 3214 released.

### Security review follow-up — December 6, 2026

The independent Security review returned `REQUEST_CHANGES`. It confirmed the lockfile fixes are compatible/dev-only and found no active `SYNC_STATE` receiver or transport; this validator is not authorization and must remain unmounted. It identified a MEDIUM integrity defect in the null-subscription reconciliation branch: after a privileged remap, membership `provider_customer_id` could remain stale. At the Founder's choice, the authorized fix updates that field to the trusted mapped `p_customer`; a PGlite regression now remaps the customer, reconciles no subscription, and checks canceled membership provenance plus entitlement removal. Focused `node --test tests/account-database.test.mjs` passed **13/13**. Independent Security, Tech Lead, and QA re-review of this exact fix is still required.

The Security review also identified a separate HIGH privacy blocker: account sync accepts minor-associated match records/notes without server-verifiable guardian consent. The Founder selected only the MEDIUM migration issue for remediation; the HIGH finding remains unaddressed and outside this stabilization fix. Do not treat browser-local consent or an age declaration as authorization, and do not enable cloud sync for minor-associated data until a separately approved server-side VPC design and applicable privacy/legal review are complete. No minor data upload or cross-account exposure was observed by the review.

The independent Tech Lead review then found a separate Stage 4 entitlement-integrity issue: a valid active/trialing provider snapshot could grant an entitlement when the linked `ce_accounts.state` was `suspended` or `deleting`. The Founder selected this local remediation. Migration 002 now marks such a subscription `reconciliation_required`, clears plan/renewal/cancel metadata, preserves trusted provider IDs for operator reconciliation, and inserts no entitlement unless the account is active. PGlite coverage exercises both suspended and deleting accounts; the focused database suite passed **14/14** after the fix. Security, Tech Lead and QA must re-review this exact SQL/test diff.

Both pending Stripe migrations remain local and unapplied. Current SHA-256 values are `4F020E603E7B91128541ADB16B213E933765B3783D19D2A4D20EB6FBD2460287` for `20261206000100_stripe_reconciliation_conflict.sql` and `A92A9199E5F3170CC01B1978023DD7D60C940F8BE1596FA61EDAEB1B3C164B57` for `20261206000200_stripe_empty_subscription_cleanup.sql`. Fresh exact-diff Security, Tech Lead and QA dispositions, hosted identity/ledger preflight, entitlement/RLS/grant evidence, and a reviewed recovery path are still required before presenting a hosted migration approval request. No hosted database or Stripe write was attempted; billing remains disabled, and no Pro product or Portal configuration was created.

The archived November 27 audit reports remain historical; current decisions and `SECURITY_FINDINGS.md` govern. Local auth/sharing/CSP, cross-device sync, cold-start PWA, VPC/minor-data controls, and migration approval remain release blockers or deliberately disabled. Phase 3 and computer vision remain excluded. Stage 6 and stabilization are not complete.
