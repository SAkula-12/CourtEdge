# CourtEdge Engineering Intelligence System 2.0

- **Assignment:** `CE-ORG-2026-11-28`
- **Date opened:** 2026-11-28
- **Owner:** CTO and Lead Engineering Manager
- **Baseline:** `4ae2294d9926489b8553987e134413e61a13a9d4` (`main`, clean, synchronized with `origin/main`)
- **Authorization:** Founder-authorized local organization, agent, skills, workflow, automation, and documentation upgrades. Local commits authorized. No push, public deployment, Phase 3, CV, external accounts, paid services, or production infrastructure.
- **Phase 2:** My Tennis completed and preserved; see [Phase 2 checkpoint](phase-2-my-tennis.md). Do not overlap or rewrite Phase 2 work.
- **File ownership:** CTO coordinates; specialists receive bounded scopes and disjoint files. Existing application/scoring/privacy files are out of scope unless required for verification infrastructure and explicitly reviewed.

## Objective and definition of done

Improve autonomy and verifiable engineering quality with minimal additional machinery. Distinguish actually tested runtime capabilities from static configuration. Preserve the nine specialists, authoritative policies, app behavior, and existing security gates. Add only useful shared procedures, reusable skills/workflows, a concise founder guide, a cross-platform capability matrix, and deterministic automation where dependency and CI costs justify it.

Completion requires:

- Current platform capabilities verified against official docs and available local evidence.
- A shared task lifecycle and CTO routing/DoD compatible with Codex, Antigravity, and Copilot.
- Concise reusable skills and procedures with native adapters only where supported.
- Practical local-first task and handoff records without redundant tracking systems.
- Meaningful safe enforcement and test automation, not advisory claims misrepresented as hard controls.
- Bounded representative functional evaluations, honest capability matrix, complete verification, and local commits.
- No modification to Phase 2 application delivery or restricted scope.

## Initial baseline

- Worktree was clean; `main` and `origin/main` both at `4ae2294`; no ahead/behind commits.
- Existing nine-role definitions exist in `.agents/agents/`, `.codex/agents/`, and `.github/agents/`; shared rules under `.agents/rules/`; GitHub Actions security workflow exists.
- Shared institutional records include `TEAM.md`, `WORKFLOW.md`, `HANDOFF.md`, `DECISIONS.md`, `SECURITY_POLICY.md`, `SECURITY_FINDINGS.md`, design system, checkpoints, and Phase 2 artifacts.
- Phase 2 My Tennis and Phase 1 browser smoke have completed verification; do not restart them.
- Existing security workflow runs on push/PR to `main`; prior cross-platform test-discovery fix is in `package.json`.
- Before this upgrade, no skill discovery, host-side hook, worktree automation, or task DB was presumed operational from configuration alone. See the evidence-based [capability matrix](../PLATFORM_CAPABILITIES.md); only the current Copilot SDK specialist delegation was exercised in this session.

## Work plan / status

| Workstream | Status | Owner | Files / outputs | Acceptance |
|---|---|---|---|---|
| Current-state and capability audit | Complete | CTO + DevOps | [Platform matrix](../PLATFORM_CAPABILITIES.md), official sources and local tool evidence | Documented, configured, and runtime-tested states distinguished |
| CTO autonomy, task routing, specialist ownership | Complete | CTO + Tech Lead | Root instructions, shared team/workflow, platform role adapters | CTO/Tech Lead split, exact file ownership, gates, current baselines |
| Reusable skills and portable workflows | Complete | CTO | Five `.agents/skills/*/SKILL.md` manifests; reusable workflows in shared guidance | One documented skills location supported across three clients; no deprecated-format duplication |
| Knowledge index, task tracking, interruption recovery | Complete | CTO + Tech Lead | `KNOWLEDGE_INDEX.md`, `WORKFLOW.md`, `HANDOFF.md` | Existing checkpoints remain the sole durable task record |
| Practical verification and browser regression | Complete | DevOps + QA + Security | `scripts/security-check.mjs`, `tests/security.test.mjs` | Staged-blob scanner regression and all relevant local checks pass; no UI changes requiring a new browser pass |
| Enforcement and parallel execution procedures | Complete | Tech Lead + Security | Corrected Antigravity tool names, read-only Security profile controls, documented client limits | Hard controls distinguished from advice; hooks not enabled without runtime tests |
| Founder operating guide and capability matrix | Complete | CTO + DevOps | Knowledge index, shared workflow, capability matrix | Resumable entry point with unavailable hosts and remaining evidence gaps |
| Evaluations and final verification | Complete | CTO | Full local verification and static customization-schema validation pass; authorized local commit is the final action | All relevant checks pass; no app or dependency changes |

## Progress log

- 2026-11-28: Checkpoint opened after inspecting clean baseline, agent directories, team roster, handoff process, Phase 2 status, and active CI workflow.
- 2026-11-28: DevOps, Tech Lead, and Security completed bounded read-only capability, orchestration, and governance reviews. Official platform docs were inspected; current local evidence is in `PLATFORM_CAPABILITIES.md`.
- 2026-11-28: Corrected authorization language, CTO/Tech Lead separation, frontend/data/devops file boundaries, stale lint/framework/design guidance, and Antigravity tool identifiers that did not match its documented tool names. Security review tools were restricted where the client supports an allow-list; Codex Security has shell execution disabled.
- 2026-11-28: Added five portable project skills and an index. No hooks or duplicate task database were introduced; client hook execution and branch rules remain unverified.
- 2026-11-28: Security review identified that the scanner read working-tree bytes instead of staged index blobs. After Founder selected “Fix all issues,” the scanner now checks both versions and a synthetic staged-only regression test passes.
- 2026-11-28: Final local verification passed: 34/34 tests (0 failed/skipped), ESLint, non-incremental TypeScript, security scanner (179 paths, 0 violations), diff check, and static validation of all nine role adapters per platform, five skill manifests, and six rules. No application, route, dependency, or visible UI behavior changed, so the existing production-build and browser evidence was not invalidated and neither was rerun.
- 2026-11-28: Updated project status and this checkpoint for handoff. No push or hosted workflow was triggered. Required GitHub branch checks, Antigravity runtime/profile discovery, Copilot extension/profile discovery, and shared-skill runtime discovery remain unverified.

## Constraints and escalation

- CV and Phase 3 remain indefinitely excluded until separate authorization.
- No production/customer data, credentials, external targets, paid services, external accounts, deployment, or push.
- Do not infer native features from filenames or descriptions. Test or mark configured/unverified.
- Do not create large generic frameworks or docs without an identified operating benefit.
- Stop and record a blocker if a necessary platform capability requires unavailable authorization or permissions.

## Closure

### Resumed completion — 2026-11-28

- Found the EIS implementation intact as uncommitted changes at `c8ad55a`; preserved all changes.
- Tech Lead and Security identified a traversal path issue in worktree create/remove. Restricted names to safe single segments; enforced containment under `.courtedge/worktrees`; rejected redirected/symlink/junction metadata, worktree roots, and targets; refused existing create targets and dirty removals. QA identified dangling-link detection and the helper now uses `lstat` first.
- Organization tests cover ordinary names, traversal and Windows path syntax, managed-root containment, existing targets, directory symlinks/junctions, and dangling links. Run Windows elevated because sandbox denied Git metadata and symlink writes. Runtime create/list/isolation/clean removal and temporary branch cleanup succeeded; final enumeration showed only the main worktree.
- Local `core.hooksPath` is `.githooks`. Actual `git hook run pre-commit` on staged relevant changes passed the scanner (190 paths) and all 38 tests. Git local hooks are bypassable and do not replace CI.
- Short prompt evidence: “Fix scoring undo safely” selected `courtedge-scoring-change`; lifecycle dry-run displayed exclusions/gates and executed no commands. No implementation was authorized or performed by that dry-run.
- Final `npm.cmd run verify:full` passed after the dangling-link fix: 38/38 tests, lint (0 warnings), TypeScript, 190-path scanner, webpack build, Chromium route-render smoke (1/1), post-build scanner, and npm audit (0 vulnerabilities).
- Independent final Tech Lead and Security reviews approve containment; QA verdict is PASS_WITH_NOTES. Browser automation remains a narrow route-render smoke, not a full user-flow suite.
- Runtime results are Windows-only on Node 26.13.1. CI is configured for Ubuntu Node 24; no remote run was triggered. Antigravity/Copilot host-native skill/profile discovery, model allocation, branch protection, and host-managed worktrees remain configured/documented or unsupported/unverified as detailed in [PLATFORM_CAPABILITIES](../PLATFORM_CAPABILITIES.md).
- Updated the founder guide and capability/status navigation. CV, Phase 3, paid services, customer contact, deployment, production infrastructure, and push remain excluded.

Actual short-prompt routing, worktree lifecycle, installed-hook execution, independent reviews, and full verification are complete. Remaining closure steps are final sensitive-content/diff review, local commit, and clean status. Do not push or trigger GitHub Actions.

## CE-001 worktree containment test portability — 2026-11-28

- **Baseline:** Clean `main` at `13e7746`, matching the local `origin/main` tracking ref.
- **Assignment:** Verify and repair the reported Ubuntu containment-test failure using native paths. Preserve all assertions and worktree protections. Run the full profile and obtain DevOps, Security, and QA review.
- **Scope:** DevOps owns `tests/organization.test.mjs`. CTO owns institutional records and full verification. Security and QA review the resulting diff independently. This assignment requires separate Founder approval for a commit, push, or deployment.
- **Root cause:** [Ubuntu Node 24 Actions run](https://github.com/SAkula-12/CourtEdge/actions/runs/46181151386/job/141090752580) failed at `tests/organization.test.mjs:27`, with 37 passed and one failed. `win32.join()` generated backslashes that native POSIX `resolve()` interpreted as literal filename characters. The valid child therefore failed containment.
- **Repair:** DevOps changed the fixture root to `resolve('repo')` and used native `join()` for all four targets. Expected outcomes remain `true, false, false, false`. The separate Windows syntax assertion, junction and symlink fixtures, and production worktree scripts remain intact.
- **Review:** DevOps confirmed the path mismatch and repair. QA returned `PASS_WITH_NOTES` after exercising the original and revised test bodies and containment logic with POSIX path semantics on Windows. The original rejected the valid child and the revision passed all four assertions. Security returned `PASS` after comparing the CTO-supplied diff evidence with the baseline and reviewing containment, traversal, link, and target protections.
- **Full verification:** `npm.cmd run verify:full` exited 0 on Windows with Node 26.13.1 and npm 11.20.0. All 38 Node tests passed with zero failures, skips, cancellations, or todos. ESLint and non-incremental TypeScript passed. Source and required-build security scans each reported 190 source/config paths and zero violations. The webpack build succeeded, Chromium smoke passed 1/1, and the high-threshold npm audit reported zero vulnerabilities. The initial sandboxed run stopped at 37/38 because Windows denied the existing junction fixture with `EPERM`. The approved run outside the sandbox passed that fixture without modifying it. `git diff --check` passed.
- **Local verdict:** All local gates passed. The Founder approved committing and pushing the reviewed CE-001 fix and records and requested monitoring the resulting Ubuntu Node 24 run through completion.
- **Hosted verdict:** [Actions run 46182278337](https://github.com/SAkula-12/CourtEdge/actions/runs/46182278337) completed successfully on Ubuntu with Node 24.22.3 for commit `2a5b171`. The original containment failure passed. All 38 Node regressions passed with zero failures or skips. Lint, TypeScript, webpack build, both security scans, and the Chromium smoke passed. The dependency audit reported zero vulnerabilities.

## EIS 2.1 initial workstreams — 2026-11-28

- **Baseline:** `2a5b171` on `main`. Founder resumed EIS 2.1 with remediation and interactive browser regression as the first workstreams. The CE-001 push approval covered its prior commit.
- **Scope:** Extend the existing lifecycle and Playwright workflows. Use synthetic fixtures and retain all existing gates. Phase 3, deployment, and computer vision are excluded.
- **Routing:** Tech Lead reviews the implementation split first. QA owns match and analytics browser tests. DevOps owns lifecycle tooling. CTO owns remaining browser tests and records. Independent reviewers follow each implementation.
- **Lifecycle finding and repair:** Tech Lead reproduced a false green when verification was interrupted. A synthetic `SIGTERM` child result caused the actual lifecycle entry point to exit 0. DevOps implemented attempt 1 in the shared verification runner. The same reproduction now exits 1 and identifies the regression gate, signal, and DevOps triage role. Both focused regressions passed and Tech Lead independently approved. The runner also preserves ordinary nonzero statuses and stops at the first failed gate. `WORKFLOW.md` documents native dispatch, independent review, checkpointing, and a two-attempt bound.
- **Browser initialization finding:** The first authorized combined Playwright run rejected `defaultBrowserType` in a nested `test.use()` because that option is worker-scoped. Attempt 1 assigned to DevOps in `tests/e2e/profile.spec.ts`. Next check is combined browser verification and independent review of the corrected context options.
- **Browser repair and recheck:** DevOps replaced the worker option with context-scoped mobile settings. Tech Lead identified a relative analytics table locator, which QA corrected. Subsequent Chromium output identified ambiguous profile, setup, and alert locators. The CTO scoped them to their native roles and regions. Security requested direct checks for profile-key removal and distinct database fault outcomes. The focused run passed all nine new tests in 22.6 seconds. The existing Chromium job discovers both specs without a workflow change.
- **Short prompt:** `npm.cmd run lifecycle -- --dry-run 'Fix interrupted verification tests'` selected `courtedge-verification`. The live assignment followed the same routing from the Tech Lead finding to DevOps, two focused checks, and independent Tech Lead, QA, and Security reviews.
- **Client and nested evidence:** The active Codex host launched one depth-two DevOps child under Tech Lead. The child returned its owned domain, with no file actions or further delegation. The installed Codex CLI v0.172.0 separately invoked `courtedge-devops` in a read-only ephemeral smoke. Its reply named dependency-change approval and build/deployment infrastructure. The CLI reported 22,992 tokens for the entire smoke and warned that the ephemeral agent hook lacked a parent transcript. Native skill auto-selection, client hooks, and Antigravity and Copilot execution remain external smoke checks. [Founder guide](../FOUNDER_GUIDE.md#check-a-new-engineering-client)

| Specialist | Completed contribution | First verification and rework |
| --- | --- | --- |
| Tech Lead | Approved scope, discovered interrupted-run false green, independently checked the fix, reviewed match tests, and completed the nested smoke. | Original CLI exited 0 for a signaled child. Fixed CLI exited 1. The match review found one relative locator that QA corrected. |
| DevOps | Implemented structured verification failures, two regressions, and the browser initialization repair. | Both focused Node tests passed. Browser initialization succeeded after removal of the worker-scoped option. |
| QA | Wrote match and analytics tests and independently reviewed lifecycle and profile coverage. | Initial sandboxed browser launch was interrupted with no loopback listener. Both match cases passed on the first authorized run that reached the spec. Final profile review passed. |
| Security | Reviewed runner boundaries and browser privacy and deletion coverage. | Requested direct profile-key assertions and IndexedDB failure coverage. Both were implemented and passed the focused browser run. |

Use DevOps for runner and browser infrastructure failures, and the feature test owner for failed behavior assertions. Reserve Tech Lead and Security for independent review where their findings affect the gate. The single CLI token count describes that smoke only. Per-role usage data was unavailable for the active host.

- **Full verification:** Windows Node 26.13.1 passed `npm.cmd run verify:full` with 40/40 Node tests, zero failures or skips, ESLint, TypeScript, webpack, 10/10 Chromium tests in 24.5 seconds, source and required-build scans (192 paths each, zero violations), and npm audit (zero vulnerabilities). Independent Tech Lead, QA, and Security passed the scoped changes. Hosted Ubuntu Node 24 verification applies to CE-001. The expanded EIS 2.1 suite is configured for discovery by the existing workflow and awaits separately authorized publication.
