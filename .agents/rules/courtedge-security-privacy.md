---
trigger: glob
globs: "**/src/app/api/**, **/src/app/parent-approval/**, **/src/app/claim-match/**, **/src/components/profile/**, **/src/components/share/**, **/src/stores/profileStore.ts"
description: "Junior privacy (COPPA/GDPR-K), API validation, PII protection, and XSS/link-spoofing guardrails for onboarding, parental consent, sharing, and API routes."
---

# CourtEdge Security & Junior Privacy Guardrails

All agents must follow `.courtedge/SECURITY_POLICY.md` and consult `.courtedge/SECURITY_FINDINGS.md`. These surfaces touch minor privacy (`isMinor`, `ParentConsent`), API endpoints, sharing flows, and persisted identity state:

1. **Mandatory Security Audit:** Any non-trivial modification here requires review by `courtedge-security` (`model: pro`) before completion.
2. **Minor Safety (PRD Section 49):**
   - Never default `recruitingDiscoverability` or `locationProcessing` open silently for unverified minors in production flows.
   - Redact minor full names and precise location metadata whenever parental permissions prohibit them.
   - Design parental consent transitions (`/parent-approval`) cleanly toward verifiable token/PIN boundaries (document remaining client-only limitations explicitly in `.courtedge/DECISIONS.md`).
3. **API & PII Hygiene (`/api/**`):**
   - Validate request payloads with explicit type/format checks (never rely solely on `.includes("@")` or unvalidated JSON fields), sanitize error responses, and **never log user emails or PII to console**.
   - Avoid volatile in-memory `Set`/`Map` abuse controls in production without noting durability limits.
4. **Link & Cross-Tab Input Safety:** Validate URL params, QR payloads, `BroadcastChannel` messages, and user-entered text defensively against XSS/spoofing.
