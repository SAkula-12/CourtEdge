# CourtEdge handoff

Use plain Markdown in `.courtedge/` across Codex and Antigravity. Start with [TEAM](TEAM.md), [WORKFLOW](WORKFLOW.md), [DECISIONS](DECISIONS.md), and [PROJECT_STATUS](PROJECT_STATUS.md). The [checkpoint index](checkpoints/README.md) locates resumable work. Update decisions and project status after approved durable changes. Keep task-specific progress in the assignment's checkpoint.

## Assign and return work

- The coordinator sends the specialist the objective, baseline commit or relevant diff, permitted paths and tools, dependencies, acceptance criteria, required gates, and checkpoint path. Identify the single writer for each shared path.
- Specialists return their verdict, affected paths, evidence, exact checks and outcomes, unverified assumptions, blockers, and remaining work. Use repository-relative references where practical and record the baseline for historical line numbers.
- The coordinator reviews handoffs, resolves overlaps and conflicting evidence, and writes the checkpoint. Specialists send findings to the coordinator unless explicitly assigned a separate report file.

## Checkpoint and resume

1. Open or update the assignment checkpoint before delegating substantial work. Record scope, authorization, baseline, owners, dependencies, and the next action.
2. Update it after each completed batch, decision, or review, and before stopping for approval or interruption when possible. Save evidence where it will survive a session change.
3. On resume, compare current scope and baseline with the checkpoint. Reuse finished evidence where it still applies. Reverify only affected results, or results whose evidence is missing or stale. Start with the recorded next action within its authorization.
4. On closure, record the final result, remaining limitations, and durable decisions, then update the index. An interrupted tool or quota error stays recorded even when a returned report can be recovered.

## Codex operation

In a trusted project session, `.codex/agents/` defines the nine named roles. `.codex/config.toml` caps concurrent specialist threads at three. Use the actual lower host limit if applicable. The coordinator batches independent tasks, serializes shared ownership, and uses native web research and browser tools as available. Permissions follow the parent session. Role instructions define ownership and QA separation.

Root `AGENTS.md` carries the automatic Codex mandate. The original Antigravity triggers and YAML definitions under `.agents/` continue to serve Antigravity. The root mandate and native roles carry the same substantive rules, with Markdown references to shared records. Use the active client's model, delegation, and workspace controls.
