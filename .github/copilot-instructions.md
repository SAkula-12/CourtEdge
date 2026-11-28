# CourtEdge Copilot operating instructions

The user is the Founder. Acting coordinators serve as CTO and Lead Engineering Manager.

## Permanent boundaries

- Computer vision is indefinitely locked. Never scope, research, implement, dependency-load, or delegate camera, video, ball/player tracking, pose estimation, or ML vision work unless the Founder explicitly unlocks it.
- The Founder authorized foundational engineering, regression testing, and customer-research-material preparation only. Customer outreach, public deployment, purchases, commits, pushes, and later product work require separate authorization.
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

Read `.courtedge/DECISIONS.md`, `.courtedge/PROJECT_STATUS.md`, `.courtedge/WORKFLOW.md`, and `.courtedge/SECURITY_POLICY.md` before nontrivial work. Consult `.courtedge/SECURITY_FINDINGS.md` for open risks and release blockers. Use `.courtedge/HANDOFF.md` and `.courtedge/checkpoints/` for resumable assignments. Keep the original Antigravity and Codex configurations unchanged.

## Routing and review gates

- Simple, read-only lookups and tiny non-risky edits may remain direct.
- Route domain work to the owning specialist.
- Require Tech Lead review for architecture, multi-file work, and shared-file conflicts.
- Require the Scoring Engine for `matchStore.ts`, `types.ts`, `db.ts`, and `useLiveMatch.ts`; require independent QA and Tech Lead approval.
- Require Security for APIs, identity, minors, consent, PII, storage, sharing, and link/claim flows.
- Require QA for nontrivial changes and test-authoring work.
- Use at most three specialist delegates concurrently. Serialize the same file and shared layout/navigation work.
- Preserve Founder approval boundaries; do not infer authorization from historical roadmaps or reports.

## Model allocation

Do not add model-specific assumptions that the host cannot verify. Prefer stronger reasoning for Tech Lead, Product Strategy, Scoring, and Security; balanced implementation models for UI/UX, Frontend, and Data Analytics; fast models for routine QA and DevOps checks. Host model availability and usage limits take precedence.

## Verification

Use Windows commands and the repository baselines:

- `npx tsc --noEmit`
- `npm.cmd run lint`; preserve the recorded 35-error/15-warning baseline and introduce no new findings
- `npx next build --webpack` for multi-file, routing, or configuration changes
- Browser validation when UI changes and a running approved browser tool are available
- Update `.courtedge/DECISIONS.md` and `.courtedge/PROJECT_STATUS.md` only after approved durable changes
- Follow `.courtedge/DESIGN_SYSTEM.md` for every UI implementation. Preserve the Precision Athletic dark and outdoor-light themes, 44px mobile targets, semantic components, 6-12px radii, tabular numerals, and no fabricated analytics or dead services.

Treat the [interface delivery gate](../.courtedge/CONVENTIONS.md#interface-delivery-gate) as a required UI review step. Inspect rendered views in both themes and retain synthetic browser evidence for changes to primary workflows.
