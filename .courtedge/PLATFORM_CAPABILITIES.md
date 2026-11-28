# Cross-Environment Capability Matrix

**Evidence date:** 2026-11-28. Official product documentation establishes documented support; repository files establish configuration; only direct execution establishes runtime behavior. These are separate claims.

## Summary

Status labels: **Operational/runtime-tested** means directly exercised here; **Configured** means repository or platform settings exist without runtime proof; **Partial** means only a bounded portion was exercised; **Unsupported** means the active environment does not provide it; **Deferred** means deliberately omitted because it would add unjustified infrastructure or violate scope.

| Requested capability | Status | Evidence and boundary |
| --- | --- | --- |
| Autonomous CTO lifecycle management | Partial | This task recovered checkpoint state, routed work, delegated independent gates, implemented remediation, verified, and updated records. The deterministic lifecycle CLI is dry-run/configuration; it does not autonomously implement or commit. |
| Specialist ownership and delegation | Operational in this assistant session | Three actual independent final reviews completed. Agent profile discovery in other clients remains unverified. |
| Automatic task classification / skill routing | Operational, bounded | Router tests and founder prompt executed; deterministic keyword rules select one skill and can misclassify ambiguous prompts. |
| Reusable skills and automatic skill selection | Configured / host discovery unverified | Five shared skill manifests and trigger map exist. Native auto-discovery was unavailable to verify across products. |
| Reusable engineering workflow | Partial | `verify:full`, lifecycle dry-run, pre-commit gate and Playwright smoke ran. End-to-end autonomous code-change lifecycle is not a CLI feature. |
| Structured task management and context retrieval | Operational | Existing checkpoint/handoff/index were recovered and updated; no second task DB introduced. |
| Automatic defect remediation | Unsupported as a guaranteed feature | Specialists can implement under an authorized assignment; no autonomous repair daemon or guaranteed unattended remediation exists. |
| Progress persistence / interruption recovery | Operational | This resumed assignment from the saved checkpoint and current working tree. |
| Cross-platform handoffs | Configured / partially runtime-tested | Markdown records and shared skills are portable; Windows was tested, Ubuntu Node 24 was not executed. |
| Git worktree management | Operational on Windows | Safe create/list/isolation/clean removal verified. Native client-managed isolation remains client-specific. |
| Enforcement hooks | Operational locally, bypassable | Actual Git pre-commit hook invoked on staged source and ran scanner plus 38 tests. Not a hard policy boundary; CI is separate. |
| Playwright browser automation | Partial, runtime-tested | One Chromium route-render smoke passed. It is not a full user-flow suite. |
| Reusable verification profiles | Operational | Full profile passed after final code changes. |
| Nested delegation / temporary helpers | Unsupported as a repository guarantee | No nested agent spawning or temporary agents are promised; use direct capped specialist delegation. |
| Agent collaboration / swarms | Partial | Three independent reviews ran concurrently. No persistent swarm manager or orchestration service exists. |
| MCP / tool integrations | Configured / host-dependent | This session used native tools. Repository configuration cannot guarantee future MCP availability or permissions. |
| Intelligent model allocation | Partial / host-dependent | Role definitions express intended strength; host rejected configured aliases, so supported default agents were used. No autonomous model entitlement is guaranteed. |
| Engineering performance tracking | Deferred | No stable useful baseline or approved telemetry exists; avoid adding an ungrounded metrics system. |

| Capability | Google Antigravity | OpenAI Codex | GitHub Copilot |
| --- | --- | --- | --- |
| Custom specialist profiles | `.agents/agents/*.md` documented and configured with documented tool names; Security’s profile is read-only; runtime not locally verified | `.codex/agents/*.toml` documented and configured; Security’s shell tool is disabled; CLI v0.172.0 is installed, but profile discovery was not smoke-tested | `.github/agents/*.agent.md` documented and configured; Security is limited to read/search and QA to execute/read/search; the local GitHub Copilot extension/CLI was not found |
| Subagents | Custom profiles and parallel invocation documented; `share`, `branch`, and `inherit` workspaces documented | Multi-agent tools enabled with a three-thread cap in `.codex/config.toml`; delegation from the installed client not tested | Subagents documented for supported VS Code clients when `runSubagent` is enabled; they cannot create nested subagents |
| Shared skills | Five manifests now exist in `.agents/skills/`; this is the documented workspace location, but runtime discovery was not tested | Five manifests now exist in `.agents/skills/`; this is a documented repository location, but runtime discovery was not tested | Five manifests now exist in `.agents/skills/`; this is a documented project location, subject to client version, but runtime discovery was not tested |
| Deterministic skill routing | Supported by shared Markdown trigger table and `scripts/skill-router.mjs`; runtime profile discovery remains host-specific | Supported by shared Markdown trigger table and `scripts/skill-router.mjs`; runtime profile discovery remains host-specific | Supported by shared Markdown trigger table and `scripts/skill-router.mjs`; runtime profile discovery remains host-specific |
| Rules / instructions | Root `AGENTS.md` and `.agents/rules/*.md`; rule frontmatter requires a valid `trigger` | Root `AGENTS.md` is the project instruction entry point | `.github/copilot-instructions.md`, with `.agents/skills/` for on-demand procedures |
| Reusable workflows | Dynamic `/run-workflow` is documented; legacy IDE markdown workflows are deprecated in favor of skills | Skills and scheduled tasks are documented | GitHub Actions CI is configured; it is not an agent task queue |
| Hooks | Workspace hooks documented under `.agents/hooks.json`; runtime unavailable | Hooks documented; no Codex-native project hooks configured | Git `core.hooksPath=.githooks` configured locally; direct pre-commit gate passed, but each clone must install it and it is bypassable with Git options |
| Worktree isolation | App/CLI supports isolated `branch` subagent workspaces; local runtime unavailable | Codex worktrees documented; runtime not independently exercised | Repository helper tested on Windows: create, list, isolated file state, clean removal, and branch cleanup passed; helper is Git-based, not Copilot-managed |
| Model routing | Profile `model` accepts `inherit`, `flash`, or `pro`; availability depends on plan/account | Profiles contain model and reasoning settings; availability depends on the active account/client | Profiles use the host default; none pins a model |
| Task continuity | Host conversations/tasks are supplemental; repository checkpoint remains authoritative | Host chat/task history is supplemental; repository checkpoint remains authoritative | Host chat/task history is supplemental; repository checkpoint remains authoritative |

## Runtime evidence on this machine

- Windows; Node.js `v26.13.1`; npm `11.20.0`.
- `codex.cmd --version` reports Codex CLI `0.172.0`. PowerShell script execution blocks the `codex.ps1` shim, so use the `.cmd` entry point rather than changing the machine’s execution policy.
- Antigravity `agy` and `antigravity` executables are not on `PATH`. The installed Antigravity application itself was not checked or exercised.
- GitHub Copilot CLI reports that it is not installed. The inspected VS Code extension list did not include the GitHub Copilot extension. Do not install tools or change the execution policy without authorization.
- This Copilot SDK session successfully launched and received results from three bounded specialist agents. This verifies delegation in this assistant session only; it does not prove that the local Antigravity, Codex, or GitHub Copilot profile files were discovered by their respective clients.
- Deterministic skill router and lifecycle dry-run passed locally; this does not prove native client skill/profile discovery or autonomous model selection.
- The local Git pre-commit gate passed its scanner; automatic invocation by the Git client and a staged-relevant commit were not separately exercised yet. Git can bypass local hooks, so CI remains the shared enforcement boundary.
- Windows worktree create/list/isolation/removal passed. Ubuntu Node 24 was not executed locally; the pinned CI workflow targets Ubuntu/Node 24 but remains unverified until it runs remotely.
- Project agent-profile discovery, shared-skill discovery, account entitlements, branch-protection settings, and platform-managed worktrees remain unverified.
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
