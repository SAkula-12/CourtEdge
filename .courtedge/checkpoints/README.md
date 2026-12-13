# Assignment checkpoints

The [independent security review](independent-security-review.md) supersedes historical security evidence where later changes affected the tested code.

| Assignment | Status | Next action |
| --- | --- | --- |
| [Stabilization and remediation](stabilization-remediation.md) | Stage 3 analytics/UI delta Tech Lead-approved; overall Stage 3 conditional due VPC blocker. Stage 4 local patch Security `CONDITIONAL_PASS`/Tech Lead `APPROVE`; focused QA pending. Stage 5–6 acceptance incomplete. | Record focused QA evidence, continue Stripe sandbox setup within the existing gates, and prepare a hosted migration approval request only after recovery/identity preflight and separate Founder authorization; do not apply or enable billing without approval. |
| [Phase 1B commercial accounts](phase-1b-commercial.md) | In progress. Local implementation authorized. | Verify account and privacy boundaries before any hosted migration request. |
| [Engineering Intelligence System and CE-001](engineering-intelligence-system-upgrade.md) | EIS 2.0 complete. CE-001 passed hosted Ubuntu verification. EIS 2.1 passed full local verification. | See the checkpoint for specialist evidence, remaining client smoke checks, and hosted verification status. |
| [Phase 2: My Tennis](phase-2-my-tennis.md) | Local delivery complete and verified. | Founder review; keep Phase 3, cloud, deployment, and CV blocked. |
| [Professional interface redesign](professional-interface.md) | Implementation and verification recorded. | Review the redesign locally before approving any later phase. |
| [Product and business evaluation](product-business-evaluation.md) | Assessment and roadmap complete. | Await Founder approval for demand validation. |
| [Foundational engineering](foundational-engineering.md) | Implemented and verified. | Await Founder review before the next major phase. |
| [Cybersecurity hardening](security-hardening.md) | Hardening, governance, verification, and specialist reviews complete. | See [Claude Opus handoff](claude-opus-security-handoff.md) for independent review; resolve cloud blockers before any public release. |
| [Codex organization migration](codex-organization-migration.md) | Complete. Static checks and one CLI smoke passed. | Use the assigned specialist in future authorized work and record client-specific issues if they arise. |

Create one Markdown file per substantial assignment. Record the date, objective, owner, baseline, authorization and exclusions, work completed with evidence, pending work and review gates, blockers or uncertainty, and next authorized action. See [HANDOFF](../HANDOFF.md) for the update and resumption procedure.
