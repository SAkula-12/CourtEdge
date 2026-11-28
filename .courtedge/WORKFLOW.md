# CourtEdge Development Workflow

This is the portable task lifecycle for all clients. Read [TEAM](TEAM.md) for owners, [HANDOFF](HANDOFF.md) for continuity, and [PLATFORM_CAPABILITIES](PLATFORM_CAPABILITIES.md) before relying on host-specific features.

## 1. Scope and preparation

1. Restate the requested outcome, permitted actions, exclusions, and authorization. A prior approval applies only to its stated scope; a commit approval is not push approval.
2. For nontrivial work, read the relevant decisions, project status, security findings, and existing checkpoint before planning or delegating.
3. Identify the baseline, exact files, domain owner, dependencies, acceptance evidence, and required independent gates. Read installed framework documentation before changing framework-sensitive code.
4. Ask the Founder only when a material product, privacy, security, cost, permission, or behavior decision is genuinely unresolved. Otherwise proceed within the authorized scope.

## 2. Route by impact and risk

Risk gates override any complexity tier:

- **Direct:** Handle simple lookups and small, non-sensitive changes directly. Avoid delegation when the task fits one focused pass.
- **Single-domain:** Assign the owning specialist. Require independent QA for nontrivial implementation; add Security for a security-sensitive surface.
- **Cross-file or architectural:** Ask the Tech Lead for a bounded design and ownership split before implementation. The CTO remains accountable for delegation and sequencing. Parallelize only independent work on disjoint files; use one writer per file and the active host’s supported workspace isolation.
- **Strategic product work:** Obtain Founder authorization for the product scope first. Product Strategy and UI/UX shape the brief; Tech Lead defines implementation boundaries; the CTO sequences execution and reviews evidence.
- **Scoring, schema, persistence, undo, or live-sync work:** The Scoring Engine is the sole writer for `matchStore.ts`, `types.ts`, `db.ts`, and `useLiveMatch.ts`. Require independent QA and Tech Lead approval. If Tech Lead authored the implementation, appoint a different final approver.
- **Sensitive security work:** Require Security review for auth, APIs, consent, minors, PII, storage, sharing, claims, or security controls. Keep the review independent and read-only unless a remediation is separately assigned.
- **Explicit vulnerability review:** Use the designated security-review capability first when available. Scope it to the request; do not turn a bounded review into a broader audit.

Only delegate self-contained work with a meaningful independent result. Respect the lower of the client limit and three concurrent specialists. Reuse existing roles before proposing a new specialist. Do not assume one client’s nested delegation, hooks, worktrees, browser, or model configuration is available in another.

## 3. Portable task ticket

For delegated or multi-file work, give every owner:

`Objective | Authorization and exclusions | Baseline | Owner and exact paths | Dependencies / sequence | Acceptance evidence | Required reviewers | Available host capabilities | Checkpoint`

Name one writer per file. A reviewer reports findings and evidence to the CTO; reviewers do not silently take over implementation.

## 3A. Automatic skill routing

| Instruction signal | Skill |
| --- | --- |
| Cross-file delegated work or task handoff | `courtedge-task-lifecycle` |
| Tennis scoring, schema, undo, persistence, or live sync | `courtedge-scoring-change` |
| Security, consent, PII, storage, secrets, auth, or sharing | `courtedge-security-review` |
| Visible UI, accessibility, responsive layout, or theme | `courtedge-ui-delivery` |
| Tests, lint, TypeScript, build, browser, or quality gate | `courtedge-verification` |

Use `npm.cmd run skills:route -- "<short instruction>"` for a deterministic routing hint. Host skill discovery and selection remain runtime capabilities, not guarantees. No skill bypasses authorization or independent review gates.

Use `npm.cmd run lifecycle -- --dry-run "<short instruction>"` to demonstrate routing and exclusions. Use `npm.cmd run lifecycle -- "<short instruction>" --verify=quick` only after a change is authorized; `--verify=full` includes build, Playwright smoke, post-build scanner, and audit.

Nested delegation is not a repository guarantee. The CTO launches bounded specialists directly; specialists report to the CTO and do not spawn child agents unless the active host proves that capability and it remains within the three-specialist limit.

## 4. Verification and delivery

Run the smallest checks that directly cover the change. Use repository commands and platform-appropriate equivalents:

- Regression tests: `npm.cmd test`; report the runner’s actual pass/fail/skip counts.
- TypeScript: `npx tsc --noEmit --incremental false`.
- ESLint: `npm.cmd run lint`; current recorded baseline is **0 errors and 0 warnings**.
- Production build: `npx next build --webpack` for app, route, build-config, or substantial cross-file changes.
- Security scanner: `npm.cmd run security:check` for security-sensitive changes and milestone verification; use `-- --require-build` only after a production build when checking client bundles.
- Dependency audit: `npm.cmd audit --audit-level=high` when dependency/security scope or release readiness requires it.
- Browser: use approved tooling and synthetic data for visible UI changes; check both themes and the changed primary interaction.
- Diff: `git diff --check`; inspect the exact diff and preserve unrelated work.

Report commands, results, counts, baseline deltas, and skipped checks with reasons. A successful command is not evidence that an unrun check passed. Never weaken a test or gate to obtain a pass.

### Remediate a failed gate or specialist finding

During an authorized assignment, the CTO runs this loop as soon as a gate fails or a specialist reports an actionable finding. The verification profiles emit a `verification_failed` record with the failed gate, exit code, and triage role. Use it alongside the failing test or reviewer evidence to identify the affected files and their owner. Interruptions and command launch failures route to DevOps for environment triage.

1. Write the finding, baseline, reproduction, owner, and next check into the existing checkpoint. Include the pending attempt number before dispatch so a resumed session can account for interrupted work.
2. Dispatch one specialist with write ownership for the affected paths. Require a root-cause fix within the assignment and a check that exercises the original failure. Keep regression expectations and security controls intact.
3. Ask an independent reviewer to check the exact diff and evidence. Include Security for a sensitive surface. Run the failing gate again, then run the verification profile required by the assignment. Keep the original result in the checkpoint beside the new result.
4. Allow two remediation attempts per finding. Stop earlier if the same failure recurs with no new evidence, the fix exceeds the authorized scope, or a required specialist, permission, or runtime is unavailable. Record the blocker and the next action that would unblock it.

The active CTO session dispatches specialists using the host's delegation tools and resumes from the checkpoint. The repository commands run verification and report status. Each failure stops the current profile with a nonzero exit code.

## 5. Durable progress and closure

- Use the existing `.courtedge/checkpoints/` record for substantial work or work likely to span sessions. Do not create a second task database or duplicate the project history.
- Before delegating, record objective, scope, authorization, baseline, owners, dependencies, and next action. Update after material findings, decisions, implementations, and reviews.
- Before interruption, record verified results, changed paths, unresolved findings, and the exact next authorized action. On resume, compare the live tree with the checkpoint and reuse only still-valid evidence.
- At closure, reconcile specialist reports, update durable decisions/status when warranted, update the checkpoint index, and state remaining blockers. Do not commit, push, deploy, or contact customers without explicit task-scoped authorization.

For visible interface changes, apply the [interface delivery gate](CONVENTIONS.md#interface-delivery-gate) and preserve the Precision Athletic standards in [DESIGN_SYSTEM](DESIGN_SYSTEM.md).
