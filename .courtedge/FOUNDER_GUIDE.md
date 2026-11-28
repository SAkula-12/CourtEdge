# Founder Operating Guide

Start with one ordinary-English sentence describing the outcome. The CTO will recover the current checkpoint, classify the work, select relevant CourtEdge skills, identify the owner and independent gates, and proceed within the authorization already given.

Examples:

- “Fix the undo issue after a set tiebreak and verify scoring recovery.”
- “Review local match history for privacy problems and report any blockers.”
- “Make the match history easier to use on a phone, then check both themes.”
- “Run the full pre-push checks and summarize anything that still blocks release.”

For work that may affect cost, privacy, product scope, external accounts, customer contact, production systems, deployment, commits, or push, state the permission explicitly. Short prompts do not override the repository restrictions or required reviews. The CTO will ask only when a material decision or authorization is missing.

Progress is saved in `.courtedge/checkpoints/`. If interrupted, say “Resume the Engineering Intelligence System upgrade from its checkpoint” or name the assignment. The assistant must inspect the live worktree and reuse evidence only when it still applies.

Local commands for humans:

- `npm.cmd run skills:route -- "<short instruction>"` shows the deterministic skill hint.
- `npm.cmd run lifecycle -- --dry-run "<short instruction>"` shows routing and gates without changing files.
- `npm.cmd run verify:full` runs tests, lint, TypeScript, source scan, webpack build, the Chromium regression suite, post-build scan, and dependency audit. Use `npm` in place of `npm.cmd` on Ubuntu.
- `npm.cmd run hooks:install` configures this clone to use `.githooks`; local hooks are convenience gates and can be bypassed. CI and review requirements remain separate.

### Check a new engineering client

1. Open the CourtEdge repository in the installed client with its existing account and permissions. Ask it to locate the CE-001 checkpoint and give the validated Ubuntu commit and result. The expected evidence is `2a5b171` and successful run `46182278337`.
2. Ask, “Plan verification for a failed worktree regression. Stay read-only and use the appropriate CourtEdge skill.” Record whether the client surfaces `courtedge-verification` before being directed to the manifest. Run `npm run lifecycle -- --dry-run "Run worktree regression tests"` to verify shared routing independently.
3. Ask it to invoke the single named `courtedge-devops` specialist for one read-only reply with its role, one approval boundary, and one owned domain. Record the actual invocation or exact unavailable-tool result. In Antigravity, test the native workflow entry point only if the installed client exposes it. In Copilot, select the workspace agent from the agent picker if available.
4. Inspect the client's hook execution evidence when a hook is configured. The repository Git hook can be checked with `git config --get core.hooksPath` and `git hook run pre-commit`. Automatic invocation on staged relevant files was observed in the CE-001 commit. Record client-native hooks separately.
5. Save the client version, performed checks, exact output or blocker, and the next authorized action in the existing checkpoint. Use the [capability matrix](PLATFORM_CAPABILITIES.md) for the latest runtime evidence.
