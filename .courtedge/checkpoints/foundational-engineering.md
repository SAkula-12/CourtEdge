# Foundational engineering

The Founder approved the player-centered hybrid strategy and foundational engineering. Baseline is `5071aa5` for application code. Computer vision remains locked. Customer outreach, public deployment, purchases, and pushes require authorization.

## Baseline and acceptance

- TypeScript passed. ESLint reported 35 errors and 15 warnings. Package scripts had no automated regression entry point.
- Scoring owns premature standard tiebreak, recovery, undo and persistence consistency. QA and Tech Lead independently review. Regression cases should cover ordinary and no-ad play, deciding tiebreak, failed writes and reload.
- Security owns local privacy defaults, prototype routes and data collection. Successful containment requires no simulated consent, email or transfer success and no unnecessary personal data sent or logged.
- CTO owns truthful match surfaces and chronology. Remove fabricated live results and restore set/game/point ordering without altering stored records.

## Progress

The Tech Lead reviewed architecture before scoring edits. Dashboard, claim, guest transfer, and sync surfaces now describe actual availability. Play-by-play orders points by set, game and point. Security disabled prototype live routes, removed unverified consent and teaser email handling, and added legacy junior profile cleanup.

The Node test runner is available through `npm test`. Eight tests passed in the interim suite, including transactional rollback through a persistence adapter. This adapter does not exercise real browser IndexedDB. The first webpack build hit a Windows sandbox directory permission error. An approved rerun passed on an intermediate snapshot. QA identified concurrency and storage-error presentation issues. Store and UI changes to resolve them are in progress. Re-run verification on the final candidate.

Customer discovery materials are in [customer research plan](../audits/customer-research-plan.md). No outreach has started. The [product roadmap](../audits/development-roadmap.md) retains later opportunities.

## Review and browser verification

- Tech Lead approved the scoring and persistence changes. QA passed with notes. Security verified contained routes and migration using synthetic data.
- Browser verification found a setup regression missed by the initial fixtures. The idle GameTime form could display while the store required SETUP. The guard now accepts IDLE and SETUP while still excluding active matches.
- A browser smoke test started a synthetic match, recorded a point, reloaded with the point and undo available, undid the point, and reloaded again with zero points. This exercised actual local IndexedDB. The Node adapter covers additional rules and injected rollback.
- Older records without undo metadata remain readable and cannot undo those historical points. Forfeit-result metadata and a cross-browser device matrix are follow-up work. Local sharing prototypes are disabled pending authorization infrastructure.

## Final verification

The reviewed candidate passed all nine Node tests, TypeScript during the final webpack production build, the production build, and `git diff --check`. Full ESLint remains at 25 errors and 10 warnings, compared with 35 errors and 15 warnings at baseline. The scoped foundation is ready for Founder review. Further product development awaits approval.

## Final stabilization — November 27, 2026

- ESLint is now 0 errors and 0 warnings. The remaining lint findings were fixed rather than suppressed.
- The Node regression suite contains 12 passing tests: 10 scoring/persistence/recovery tests and 2 privacy/disabled-route tests.
- The historical eight-versus-nine discrepancy is reconciled: the interim suite passed eight tests; the later final suite passed nine. The current expanded suite passes twelve, because ten scoring/persistence tests plus two privacy tests are now explicit.
- Forfeit and retirement outcomes persist `winner` and `completionReason` in `DBMatch`. Legacy matches without these fields remain readable by status and set winners.
- Full-set deciding sets now remain regular sets instead of incorrectly opening a match-tiebreak decision.
- Set-tiebreak resolution now persists `DBSet.tiebreak`; undo restores the set's pre-tiebreak flag.
- Manual server switching preserves the tiebreak opener while changing only the current server.
- Coman and ordinary tiebreak coverage is included in the Node suite.
- Next.js and `eslint-config-next` are upgraded to 16.4.6. `npm audit fix` resolved the audited transitive dependency findings; the final production audit reports zero vulnerabilities.
- Standalone `npx tsc --noEmit --incremental false` passes after the webpack build regenerates `.next/types`.
- `npx next build --webpack` passes on the stabilized candidate and generates all 11 routes.
- Browser smoke passed locally on `/gametime`: synthetic setup, one-point entry, Ace classification, reload recovery, undo, and zero-point state. A 375px viewport check passed with no horizontal document overflow on Gametime and Profile. Synthetic browser storage was deleted after the smoke.
- The existing local Next.js server was reused; no deployment or public route was created.

### Historical compatibility

- Matches created before undo snapshots are readable, but points without persisted `undo` metadata cannot be undone safely.
- Legacy matches with no `winner` or `completionReason` remain inferred from set winners and status.
- Legacy tiebreak rows without a persisted target or explicit match-tiebreak flag remain best-effort; ambiguous historical records do not receive a new inferred target.
- Older open matches with no points may be classified as abandoned during recovery rather than retained indefinitely.

### Temporarily disabled or prototype-only features

- Cross-device live scoring, spectator viewing, claim/transfer flows, teaser email delivery, and the live-match mock hook remain disabled or prototype-only.
- Restore only behind server authentication, match ownership/RBAC, expiring capability tokens, validated BroadcastChannel or realtime messages, and independent Security/QA review.
- Recommended future restore order: local PWA/installability, real data export/deletion, authenticated adult pilot sharing, read-only spectator viewing, then optional co-scoring after replay-safe backend synchronization exists.
- Public or minor sharing remains out of scope until guardian consent is verifiably server-side and data-lifecycle controls are implemented.

### Remaining work

- Real browser IndexedDB storage should remain part of periodic browser gates, but all synthetic records are now cleaned.
- Add real cross-device/E2E test infrastructure and PWA offline install recovery before external pilots.
- Revisit storage/export/deletion UX and quota failure presentation.
- Add field-level historical migration tests for pre-format and pre-undo records.
- Computer vision remains indefinitely locked.
