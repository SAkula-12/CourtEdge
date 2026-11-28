# Independent security review

Baseline HEAD was `1a37e91`. Reviewed the four requested commits, permanent policy, findings, Gemini checkpoint and Opus handoff. The final two commits refactored the scanner and deletion behavior, then changed documentation only. Existing client artifact timestamps predated the final commits. Historical browser checks therefore remain useful for unchanged surfaces only.

Independent Security Engineer found age, local consent, deletion and dormant messaging issues. QA independently reproduced the historical source gates and identified test-count, engine and CI evidence drift. Remediation and verification are tracked in this checkpoint and the [findings register](../SECURITY_FINDINGS.md). CourtEdge remains local with public release blocked.

## Work completed

- Broadened source and bundle pattern coverage and disabled checkout credential persistence. Scanner is pattern-based and working-tree scoped. Hosted runner execution remains unverified.
- Normalized junior privacy on profile hydration and removed third-party location transmission. Blocked browser-vendor dictation for junior and unknown ages.
- Removed the mounted scorer state sync effect and blocked non-primary scoring writes. Disabled routes and API stubs remain contained.
- Added duplicate deletion protection and separate feedback for partial cleanup and empty database reopen failure.

## Verification and residual risk

- Implementation commit `ebe389b` was verified with clean ESLint under `--max-warnings=0`, TypeScript, webpack production build and the required client bundle scan. The precommit working-tree scan and staged change checks passed. The scanner examined 128 versionable text files in this workspace in addition to selected built assets.

- Windows with Node 26.13.1 ran 17 regression tests. Tests cover privacy normalization, local consent denial, header configuration, synthetic credential patterns and the dormant envelope validator. These tests do not establish transport authenticity or browser storage atomicity.
- On local production HTTP, five representative routes returned 200, the same-origin connection policy and denied geolocation were present, and X-Powered-By was absent. The disabled teaser POST returned 503.
- On the loopback production build, synthetic age 16 hid the city and country inputs, while age 24 exposed only manual entry. Guardian and live-score routes showed unavailability. The browser reported no errors during those checks. A later wording and validation edit made location optional. Actual multi-tab deletion, blocked database requests and vendor audio were not exercised in this browser pass.
- Tech Lead initially requested changes to deletion. The confirmation now requires closing other tabs and delivered storage-removal events reload profile state without rewriting the removed key. Tech Lead approved this limited mitigation and independently reran the privacy tests. In-flight changes or tabs that miss the event are residual concerns.
- npm advisory service returned zero known advisories across 444 dependencies. Hosted Ubuntu and Node 24 workflow is configured with pinned action revisions and read-only access. It has not run in this review.

Continued loopback development with synthetic data is suitable. Public release remains blocked by unverified production CSP and hosted CI, verified guardian consent where applicable, server authorization for any cross-user feature, and a reviewed data lifecycle. Browser-local age is self-reported. Whole-history and external credential stores were outside the automated scan.
