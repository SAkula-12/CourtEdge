# Codex organization migration checkpoint

- Updated November 27, 2026
- Owner is the CourtEdge CTO and Lead Engineering Manager
- Baseline is `5071aa5`
- Scope is organization migration, report recovery, and lightweight validation

## Completed

Created nine named native configurations and project concurrency settings. Added the root mandate, shared handoff workflow, decision record, and audit archive. The original Antigravity definitions remain the reference for that client. The current authorization excludes application development, dependencies, commits, and pushes.

## Validation

- Parsed all nine role files and the project settings as TOML. Checked exact role-name parity with Antigravity, the model and effort settings, and the computer vision lock in every role.
- Compared all nine archived report bodies to the saved message payloads, accounting for newline conventions. Verified the handoff links, preserved Next.js block, and unchanged Antigravity, application source, and dependency files. `git diff --check` passed.
- Codex CLI 0.172.0's local prompt inspector showed both the CourtEdge mandate and the managed Next.js block. The first sandboxed invocation hit a Windows access error. The approved retry succeeded.
- A single strict-config, read-only, ephemeral Codex smoke run reported invoking `courtedge-devops` by name. The reply identified build tooling ownership and the Founder approval boundary for dependency changes. The CLI exited successfully. It logged warnings about plugin icons, PowerShell snapshots, and resolving the ephemeral parent transcript for a hook. The other eight roles were validated statically. This run covered the CLI and did not exercise desktop registration, maximum concurrency, or application behavior.

## Remaining work

The product and business synthesis is tracked separately in the [evaluation checkpoint](product-business-evaluation.md).

## GitHub Copilot migration

- Added `.github/copilot-instructions.md` with the CTO mandate, routing, review gates, CV lock, Windows verification, and model-allocation guidance.
- Added nine project-native `.github/agents/*.agent.md` definitions matching the permanent CourtEdge roster.
- Preserved `.agents/` and `.codex/` without modifying their original configurations.
- Host-specific model identifiers, custom-agent tool exposure, browser tools, and maximum simultaneous delegates remain host capabilities rather than repository guarantees.
- Static validation: exact nine-role name coverage and CV lock; no application code, dependencies, commits, or pushes were changed for this migration.
