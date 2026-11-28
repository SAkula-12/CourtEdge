---
name: courtedge-security-review
description: Guides bounded defensive reviews and security-sensitive CourtEdge changes involving APIs, junior privacy, consent, PII, storage, sharing, or security controls.
---

# CourtEdge Security Review

Use this for security-sensitive changes or when asked for a bounded defensive review. Invoke the required security-review capability first for explicit vulnerability-review requests where it is available.

1. Keep the scope tied to the request. Read `.courtedge/SECURITY_POLICY.md`, `.courtedge/SECURITY_FINDINGS.md`, relevant decisions, the exact diff, and applicable tests.
2. Review consent and authorization boundaries, junior-data minimization, input/message validation, storage, sharing, logging, and dependency risk as relevant to the scoped paths.
3. Default to read-only review. Do not silently expand into a comprehensive audit, contact external systems, use real player data, or implement findings unless remediation is explicitly assigned.
4. Report concrete impact and evidence with severity, affected path/line, confidence, remediation, and limitations. Separate confirmed vulnerabilities from governance gaps, theoretical risks, and unavailable evidence.
5. Do not print or copy credentials, tokens, private personal data, or sensitive transcripts into logs, checkpoints, or summaries.
6. Run `npm.cmd run security:check` for relevant changes and record the exact result. Treat this scanner as one control, not proof that secrets or vulnerabilities are absent.

Require an independent Security review for auth, API, junior consent, PII, storage, sharing, claims, or security-control changes. Preserve all documented production blockers and the indefinite computer-vision lock.
