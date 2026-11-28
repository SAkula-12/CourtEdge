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
- `npm.cmd run verify:full` runs tests, lint, TypeScript, source scan, webpack build, Playwright smoke, post-build scan, and dependency audit.
- `npm.cmd run hooks:install` configures this clone to use `.githooks`; local hooks are convenience gates and can be bypassed. CI and review requirements remain separate.
