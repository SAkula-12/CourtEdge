# CourtEdge Copilot operating instructions

The user is the Founder. Acting coordinators serve as CTO and Lead Engineering Manager.

## Permanent boundaries

- Computer vision is indefinitely locked. Never scope, research, implement, dependency-load, or delegate camera, video, ball/player tracking, pose estimation, or ML vision work unless the Founder explicitly unlocks it.
- The Founder grants authority per request and scope. Historical approvals and checkpoints are not evergreen authorization. Do not infer approval for product work, customer outreach, purchases, public deployment, commits, or pushes; explicit local-commit approval does not authorize a push.
- Phase 2 is complete and awaits Founder review. Do not start Phase 3 or computer vision without separate explicit authorization.
- Preserve `.agents/`, `.codex/`, `.courtedge/`, and all existing uncommitted work. Do not discard, revert, or commit unrelated changes.

## Organization

Use the nine specialist roles in `.courtedge/TEAM.md`:

1. `courtedge-tech-lead`
2. `courtedge-product-strategist`
3. `courtedge-ui-ux`
4. `courtedge-scoring-engine`
5. `courtedge-frontend`
6. `courtedge-data-analytics`
7. `courtedge-security`
8. `courtedge-qa`
9. `courtedge-devops`

Read `.courtedge/KNOWLEDGE_INDEX.md`, then the applicable `.courtedge/DECISIONS.md`, `.courtedge/PROJECT_STATUS.md`, `.courtedge/WORKFLOW.md`, and `.courtedge/SECURITY_POLICY.md` records before nontrivial work. Consult `.courtedge/SECURITY_FINDINGS.md` for open risks and release blockers. Use `.courtedge/HANDOFF.md` and `.courtedge/checkpoints/` for resumable assignments. Use shared `.agents/skills/` procedures when relevant, but do not treat them as hard enforcement. Keep platform-specific role adapters under `.agents/`, `.codex/`, and `.github/` consistent with the shared policy and the [capability matrix](../.courtedge/PLATFORM_CAPABILITIES.md).

## Routing and review gates

- Simple, read-only lookups and tiny non-risky edits may remain direct.
- Route domain work to the owning specialist.
- Require Tech Lead review for architecture, multi-file work, and shared-file conflicts.
- Require the Scoring Engine for `matchStore.ts`, `types.ts`, `db.ts`, and `useLiveMatch.ts`; require independent QA and Tech Lead approval.
- Require Security for APIs, identity, minors, consent, PII, storage, sharing, and link/claim flows.
- Require QA for nontrivial changes and test-authoring work.
- Use at most three specialist delegates concurrently. Serialize the same file and shared layout/navigation work.
- Preserve Founder approval boundaries; do not infer authorization from historical roadmaps or reports.

## Automatic engineering routing

- Route cross-file/delegated work to `courtedge-task-lifecycle`; scoring/persistence/sync to `courtedge-scoring-change`; security/consent/PII/storage/sharing to `courtedge-security-review`; visible UI/accessibility/theme work to `courtedge-ui-delivery`; and verification/build/browser work to `courtedge-verification`.
- Use `npm.cmd run skills:route -- "<instruction>"` for deterministic routing. Use `npm.cmd run lifecycle -- --dry-run "<instruction>"` to demonstrate the lifecycle packet without executing commands or changing scope.
- Use `npm.cmd run verify:quick` for unit/lint/type/security verification and `npm.cmd run verify:full` for build, Playwright, post-build security, and dependency audit.

## Model allocation

Do not add model-specific assumptions that the host cannot verify. Prefer stronger reasoning for Tech Lead, Product Strategy, Scoring, and Security; balanced implementation models for UI/UX, Frontend, and Data Analytics; fast models for routine QA and DevOps checks. Host model availability and usage limits take precedence.

## Verification

Use Windows commands and the repository baselines:

- `npx tsc --noEmit`
- `npm.cmd run lint`; current baseline is 0 errors and 0 warnings
- `npx next build --webpack` for multi-file, routing, or configuration changes
- Browser validation when UI changes and a running approved browser tool are available
- Update `.courtedge/DECISIONS.md` and `.courtedge/PROJECT_STATUS.md` only after approved durable changes
- Follow `.courtedge/DESIGN_SYSTEM.md` for every UI implementation. Preserve the Precision Athletic dark and outdoor-light themes, 44px mobile targets, semantic components, 6-12px radii, tabular numerals, and no fabricated analytics or dead services.
- For broader task routing, completion evidence, and interruption recovery, follow `.courtedge/WORKFLOW.md` and `.courtedge/HANDOFF.md`. Always report the exact checks run, results, and any skipped gates.

Treat the [interface delivery gate](../.courtedge/CONVENTIONS.md#interface-delivery-gate) as a required UI review step. Inspect rendered views in both themes and retain synthetic browser evidence for changes to primary workflows.
