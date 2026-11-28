---
name: courtedge-task-lifecycle
description: Guides substantial CourtEdge engineering tasks, authorization checks, specialist routing, checkpoints, review gates, and interruption recovery.
---

# CourtEdge Task Lifecycle

Use this for substantial, cross-file, delegated, or multi-session work. For a small read-only lookup, follow the request directly without creating process overhead.

1. Read `.courtedge/KNOWLEDGE_INDEX.md`, the relevant decision/status records, and any active assignment checkpoint.
2. Record the exact objective, user authorization, exclusions, current baseline, affected paths, acceptance evidence, and next action. Historical approval does not grant new scope.
3. Route by the risk rules in `.courtedge/WORKFLOW.md` and ownership in `.courtedge/TEAM.md`. Name one writer per file and the independent review gates before work starts.
4. Delegate only self-contained work that can proceed independently. Confirm the active client supports the intended agent, model, tools, and workspace mode; stay within the lower of the host limit and three concurrent specialists.
5. Update the existing checkpoint after meaningful findings, decisions, implementations, and reviews. Before an interruption, write exact results, unresolved blockers, and the next authorized action.
6. At closure, reconcile evidence, report only checks actually run, state limitations, and update the checkpoint index. A commit, push, deployment, purchase, or customer contact needs explicit authorization for that action.

Computer vision is indefinitely locked. Phase 2 is complete and awaits Founder review; do not begin Phase 3 or cloud/paid infrastructure without separate authorization.
