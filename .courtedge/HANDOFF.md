# CourtEdge Handoff and Recovery

Use plain Markdown records in `.courtedge/` as the durable source of truth across clients. Start from the [knowledge index](KNOWLEDGE_INDEX.md), [TEAM](TEAM.md), [WORKFLOW](WORKFLOW.md), and [checkpoint index](checkpoints/README.md). Keep the current assignment’s checkpoint authoritative for its progress; do not duplicate it in a second task tracker.

## Assign and return work

The CTO’s ticket includes:

- Objective, task-scoped authorization, and exclusions.
- Baseline commit and relevant dirty work that must be preserved.
- Exact paths/tools owned by the specialist; one writer per file.
- Dependencies and parallel/sequential boundaries.
- Acceptance criteria, required independent gates, and checkpoint path.
- Host capabilities confirmed available; mark other features unverified.

Specialists return `PASS`, `FAIL`, `REQUEST_CHANGES`, or a scoped `CONDITIONAL_PASS`, with affected paths, evidence, exact commands and outcomes, assumptions, blockers, and remaining work. Use repository-relative paths and include line references where useful. Do not place credentials, junior personal data, or sensitive transcripts in handoffs.

## Checkpoint and resume

1. Open a checkpoint before substantial delegated work. Record date, objective, owner, authorization, baseline, exclusions, workstreams, acceptance criteria, and next action.
2. Update it after each completed batch, consequential decision, verification, or review, and before stopping for approval or interruption.
3. On resume, compare the checkpoint baseline with the current branch, worktree, and active scope. Preserve unexpected local changes. Reuse completed evidence only if the relevant files and environment have not changed.
4. Record failed, unavailable, or skipped commands as such; never convert missing evidence into a pass.
5. On closure, state the final result, commits if authorized, remaining limitations, and the next authorized action. Update `checkpoints/README.md`.

## Client adapters

Antigravity uses `.agents/agents/`, `.agents/rules/`, and `.agents/skills/`; Codex uses `.codex/agents/`, root `AGENTS.md`, and project skills; Copilot uses `.github/agents/`, `.github/copilot-instructions.md`, and supported project skills. Refer to [PLATFORM_CAPABILITIES](PLATFORM_CAPABILITIES.md) for official support and current local evidence.

Host-side task history, skills, hooks, worktrees, browser tools, and schedules are supplemental. They are not substitutes for a repository checkpoint, and a configuration file does not prove a feature was loaded or enforced. Codex project customizations require a trusted project. Copilot custom-agent/subagent behavior depends on the client and enabled tools. Antigravity profile tools and hooks must match its documented schema.

The CTO delegates directly by default. A task ticket can authorize one specialist to launch one child when the active host has demonstrated native nesting and the child has a distinct deliverable. Count the child toward the maximum of three simultaneous specialists. Delegation ends at depth two from the CTO, and children report through their assigned parent. Pass only the context the child needs. Worktrees are created only by an explicit `scripts/worktree.mjs` action or an approved host operation, and cleanup must verify the worktree is clean before removal.
