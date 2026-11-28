---
name: courtedge-verification
description: Selects and reports exact CourtEdge regression, lint, type, build, security, audit, browser, and diff checks for an authorized change.
---

# CourtEdge Verification

Use this when verifying a change, closing a task, or preparing a release decision. Follow `.courtedge/WORKFLOW.md`; run the smallest checks that cover changed behavior.

- Regression tests: `npm.cmd test`; report actual tests, pass, fail, skipped, and todo counts. Zero discovered tests is not a pass.
- TypeScript: `npx tsc --noEmit --incremental false`.
- ESLint: `npm.cmd run lint`; current recorded baseline is 0 errors and 0 warnings.
- Production build: `npx next build --webpack` for app, route, build-config, or substantial cross-file changes.
- Security: `npm.cmd run security:check`; use `npm.cmd run security:check -- --require-build` only after a production build when checking client bundles.
- Dependency audit: `npm.cmd audit --audit-level=high` when dependency/security scope or release readiness requires it.
- Diff: `git diff --check`; inspect status and the complete intended diff without disturbing unrelated work.
- UI: use an approved browser with synthetic data to exercise the changed interaction, themes, and relevant accessibility states.

Record each command, result, baseline delta, and skipped check with its reason. Do not bypass or weaken failing tests, security gates, or release blockers; do not claim a check passed if it was not run.
