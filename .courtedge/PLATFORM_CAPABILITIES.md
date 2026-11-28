# Cross-Environment Capability Matrix

**Evidence date:** 2026-11-28. Official product documentation establishes documented support; repository files establish configuration; only direct execution establishes runtime behavior. These are separate claims.

## Summary

| Capability | Google Antigravity | OpenAI Codex | GitHub Copilot |
| --- | --- | --- | --- |
| Custom specialist profiles | `.agents/agents/*.md` documented and configured with documented tool names; Security’s profile is read-only; runtime not locally verified | `.codex/agents/*.toml` documented and configured; Security’s shell tool is disabled; CLI v0.172.0 is installed, but profile discovery was not smoke-tested | `.github/agents/*.agent.md` documented and configured; Security is limited to read/search and QA to execute/read/search; the local GitHub Copilot extension/CLI was not found |
| Subagents | Custom profiles and parallel invocation documented; `share`, `branch`, and `inherit` workspaces documented | Multi-agent tools enabled with a three-thread cap in `.codex/config.toml`; delegation from the installed client not tested | Subagents documented for supported VS Code clients when `runSubagent` is enabled; they cannot create nested subagents |
| Shared skills | Five manifests now exist in `.agents/skills/`; this is the documented workspace location, but runtime discovery was not tested | Five manifests now exist in `.agents/skills/`; this is a documented repository location, but runtime discovery was not tested | Five manifests now exist in `.agents/skills/`; this is a documented project location, subject to client version, but runtime discovery was not tested |
| Rules / instructions | Root `AGENTS.md` and `.agents/rules/*.md`; rule frontmatter requires a valid `trigger` | Root `AGENTS.md` is the project instruction entry point | `.github/copilot-instructions.md`, with `.agents/skills/` for on-demand procedures |
| Reusable workflows | Dynamic `/run-workflow` is documented; legacy IDE markdown workflows are deprecated in favor of skills | Skills and scheduled tasks are documented | GitHub Actions CI is configured; it is not an agent task queue |
| Hooks | Workspace hooks documented under `.agents/hooks.json`; not configured | Hooks documented; no project hooks configured | Hooks documented; no repository hooks configured |
| Worktree isolation | App/CLI supports isolated `branch` subagent workspaces; local runtime unavailable | Codex worktrees documented; none launched in this task | No repository-level worktree setting; client support is not established by these files |
| Model routing | Profile `model` accepts `inherit`, `flash`, or `pro`; availability depends on plan/account | Profiles contain model and reasoning settings; availability depends on the active account/client | Profiles use the host default; none pins a model |
| Task continuity | Host conversations/tasks are supplemental; repository checkpoint remains authoritative | Host chat/task history is supplemental; repository checkpoint remains authoritative | Host chat/task history is supplemental; repository checkpoint remains authoritative |

## Runtime evidence on this machine

- Windows; Node.js `v26.13.1`; npm `11.20.0`.
- `codex.cmd --version` reports Codex CLI `0.172.0`. PowerShell script execution blocks the `codex.ps1` shim, so use the `.cmd` entry point rather than changing the machine’s execution policy.
- Antigravity `agy` and `antigravity` executables are not on `PATH`. The installed Antigravity application itself was not checked or exercised.
- GitHub Copilot CLI reports that it is not installed. The inspected VS Code extension list did not include the GitHub Copilot extension. Do not install tools or change the execution policy without authorization.
- This Copilot SDK session successfully launched and received results from three bounded specialist agents. This verifies delegation in this assistant session only; it does not prove that the local Antigravity, Codex, or GitHub Copilot profile files were discovered by their respective clients.
- Project agent-profile discovery, shared-skill discovery, account entitlements, hook execution, branch-protection settings, and isolated-worktree workflows were not smoke-tested.
- The Antigravity custom-agent schema and tool names were checked against its official documentation; unknown or misspelled tool names can hang a subagent, so all nine role tool lists now use documented names.

## Operational guidance

- Use `.agents/skills/` for small, on-demand, cross-client procedures; keep always-on invariants in the relevant instruction/rule files. Skills provide guidance, not a hard security boundary.
- Use Antigravity’s generated `/run-workflow` only when staged or independent agent work is worthwhile. Review its generated script and keep its work bounded. Do not treat legacy client-specific workflow files as portable.
- Hooks can execute shell commands and are client-specific. No shared hook has been added: first test its trust, platform, failure, latency, and bypass behavior in each intended client. Keep CI and the security scanner as separate gates.
- A configuration value or documented feature is not proof of enforcement. In particular, repository contents do not prove GitHub branch rules require CI or independent review.
- Preserve the existing `.courtedge/checkpoints/` workflow as the one durable, cross-environment assignment record. Do not introduce a second task database.

## Official documentation

- [Antigravity custom subagents](https://antigravity.google/docs/subagents), [skills](https://antigravity.google/docs/skills), [rules](https://antigravity.google/docs/rules), [hooks](https://antigravity.google/docs/hooks), [dynamic workflows](https://antigravity.google/docs/dynamic-workflows), [permissions](https://antigravity.google/docs/permissions), [getting started](https://antigravity.google/docs/getting-started), and [models](https://antigravity.google/docs/models).
- [Codex configuration](https://developers.openai.com/codex/config-basic/), [subagents](https://developers.openai.com/codex/subagents/), [skills](https://developers.openai.com/codex/skills/), [hooks](https://developers.openai.com/codex/hooks), and [worktrees](https://developers.openai.com/codex/app/worktrees/).
- [Copilot custom agents](https://docs.github.com/en/copilot/concepts/customizations/custom-agents), [custom-agent configuration](https://docs.github.com/en/copilot/reference/custom-agents-configuration), [agent skills](https://docs.github.com/en/copilot/concepts/customizations/agent-skills), [hooks](https://docs.github.com/en/copilot/concepts/customizations/hooks), [VS Code subagents](https://docs.github.com/en/copilot/how-tos/copilot-in-your-ide/use-copilot-agents/use-subagents), and the [feature matrix](https://docs.github.com/en/copilot/reference/copilot-feature-matrix).
