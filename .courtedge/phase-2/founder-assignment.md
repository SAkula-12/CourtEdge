# COURTEDGE — PHASE 2: MY TENNIS DEVELOPMENT

## Founder authorization

I authorize the autonomous development of Phase 2 — My Tennis, within the existing local-first CourtEdge architecture using synthetic data.

Yesterday, we established the engineering organization, product strategy, permanent development standards, scoring stabilization, professional interface, cybersecurity protections, independent security reviews, and successfully verified GitHub Actions.

Today, the priority is meaningful product development.

I do not want to micromanage the engineering team or repeatedly provide individual implementation prompts.

Act as CourtEdge's CTO and Lead Engineering Manager. Take responsibility for coordinating the entire authorized assignment from requirements through implementation, independent review, remediation, and final verification.

## 1. Mandatory subagent-driven engineering

The specialist organization exists to perform actual work, not merely to provide hypothetical advice.

Use the existing native specialist agents through the development environment's supported subagent mechanisms.

Delegate substantive responsibilities as follows:

**Product Strategist**
- Define the My Tennis product requirements.
- Prioritize features that provide meaningful value to competitive tennis players.
- Maintain the approved player-centered hybrid strategy.
- Identify unnecessary or premature functionality.

**UI/UX Designer**
- Design the complete My Tennis user experience.
- Establish information hierarchy, navigation, analytical presentation, empty states, and responsive layouts.
- Ensure the experience resembles a professionally designed athletic performance product.
- Independently critique the rendered implementation.

**Tech Lead**
- Establish the technical architecture.
- Define data contracts and module boundaries.
- Coordinate dependencies between specialists.
- Independently review architectural and data-integrity decisions.

**Data Analytics Engineer**
- Own the analytical calculation engine.
- Establish mathematically correct metric definitions.
- Implement and test analytics derived from actual persisted match information.
- Identify unavailable, incomplete, or unreliable data.

**Scoring Engineer**
- Verify interpretation of existing tennis scoring records.
- Review point, game, set, tiebreak, and match relationships.
- Validate pressure-point and serve/return calculations.
- Protect existing scoring behavior from regressions.

**Frontend Engineer**
- Implement the approved My Tennis interface.
- Integrate verified analytics and local data retrieval.
- Maintain responsive behavior and accessibility.
- Follow the permanent design system.

**Security Engineer**
- Review local data access, privacy, junior protections, deletion behavior, and information exposure.
- Independently assess security-sensitive implementation.
- Retain authority to block insecure changes.

**QA Engineer**
- Develop independent functional and analytical regression tests.
- Verify calculations using manually established expected results.
- Perform browser-based verification.
- Identify defects and verify their remediation.

**DevOps Engineer**
- Verify builds, dependencies, development tooling, automated checks, and GitHub Actions compatibility.
- Ensure new test files are included in the test command.
- Maintain reproducible Windows and Ubuntu verification.

The CTO must coordinate these specialists rather than replace them.

Use parallel execution where tasks are independent and the environment supports it. Maintain one writer per file and respect dependency ordering.

Do not fabricate specialist participation. If native subagent functionality is unavailable, document that limitation and preserve unfinished work for a capable development environment.

Use the established specialist model configurations and allocate resources intelligently.

## 2. Recover the current project state

Read the relevant existing project documentation, including:

- AGENTS.md
- .courtedge/PROJECT_STATUS.md
- .courtedge/DECISIONS.md
- .courtedge/DESIGN_SYSTEM.md
- .courtedge/SECURITY_POLICY.md
- .courtedge/SECURITY_FINDINGS.md
- Existing product evaluation and development roadmap.
- Professional interface checkpoint.
- Independent security review checkpoint.
- Relevant handoff documents.

Inspect the current repository, local Git status, existing architecture, database schema, scoring records, and rendered application.

The last verified hosted CI milestone was commit:

`dfc265244cb07b03fb98114c44be00bc3132f7f4`

All hosted GitHub Actions checks passed.

Correct stale project documentation where it contradicts verified current evidence.

Do not restart yesterday's comprehensive audits or redesign completed functionality unnecessarily.

Create a dedicated Phase 2 progress checkpoint before implementation.

## 3. Product objective

My Tennis must transform recorded tennis match information into useful, trustworthy performance insights.

CourtEdge should eventually help players answer:

1. What happened during my match?
2. What are my strengths and weaknesses?
3. What should I practice?
4. Am I improving over time?

Phase 2 focuses on the first two questions and measurable progress.

Personalized AI coaching and structured training recommendations belong primarily to Phase 3.

Establish a strong analytics foundation that future features can reuse.

Customer demand has not yet been independently validated. Do not represent proposed features as proven commercial demand.

## 4. Inspect existing data before designing metrics

The existing Dexie database contains match, set, game, point, and note records.

Inspect their actual definitions and persistence behavior.

Establish a written measurement contract identifying:

- Available data.
- How each metric is calculated.
- Required input fields.
- Numerators and denominators.
- Missing-data behavior.
- Historical record compatibility.
- Treatment of abandoned, suspended, canceled, forfeited, and incomplete matches.
- Treatment of tiebreaks and different scoring formats.
- Limitations of manually recorded information.

Never invent data or infer measurements that the scoring system does not actually capture.

Do not calculate unsupported metrics such as serve speed, shot placement, or first-serve percentage unless the required underlying information is genuinely recorded and reliable.

Display unavailable information honestly.

## 5. Build My Tennis

Replace the existing My Tennis placeholder with a functional local analytics experience.

### A. Performance overview

Present meaningful metrics supported by existing records.

Potential metrics include:

- Matches played.
- Wins and losses.
- Match win percentage.
- Sets won and lost.
- Games won and lost.
- Total recorded points.
- Point win percentage.
- Recent performance.

The Data Analytics Engineer must determine which metrics are reliably supported.

Clearly distinguish match results from point-level performance.

### B. Match history

Allow players to:

- View previously recorded matches.
- Understand match dates, results, formats, surfaces, and completion status.
- Open individual match records.
- Filter and sort history where supported by real data.
- Distinguish completed, incomplete, abandoned, canceled, and forfeited matches.

Preserve privacy protections when displaying player and opponent information.

Do not mix unrelated local records or present local storage as authenticated personal ownership.

### C. Individual match analysis

Develop a useful match detail experience containing supported information such as:

- Final result.
- Set-by-set and game-by-game breakdowns.
- Recorded point outcomes.
- Serve and return performance.
- Point classifications.
- Pressure-point performance.
- Match notes and observations.
- Chronological match progression.

Only include metrics validated by the Analytics and Scoring Engineers.

Verify that chronological ordering remains correct across games, sets, and tiebreaks.

### D. Performance trends

Provide meaningful comparisons across recorded matches.

Where supported, allow analysis by:

- Date range.
- Surface.
- Match format.
- Recent match performance.
- Serve and return outcomes.
- Recorded point classifications.

Use understandable charts and summaries.

Avoid misleading comparisons caused by small sample sizes, incomplete records, incompatible scoring formats, or missing information.

Display sample sizes where meaningful.

### E. Tactical and pressure insights

Evaluate the existing point classifications, shot types, critical-point flags, and notes.

Implement factual statistical summaries only where data quality supports them.

Examples may include:

- Recorded winners and errors.
- Performance on serve and return.
- Conversion of defined pressure opportunities.
- Point sequences and scoring momentum.

Do not invent causal explanations or claim that descriptive statistics prove why a player won or lost.

### F. Empty and incomplete states

My Tennis must remain useful and professionally designed even when no match information exists.

Provide clear guidance directing users to GameTime.

Never populate the normal application with fabricated match results, fake performance metrics, or demonstration charts.

Synthetic fixtures are permitted exclusively for development and testing.

## 6. Professional interface requirements

Follow the established Precision Athletic design system.

Do not revert to generic AI-generated SaaS layouts.

The experience should prioritize:

- Purposeful sports-specific layouts.
- Clear numerical hierarchy.
- Restrained colors.
- Tabular numerals.
- Meaningful data visualization.
- Consistent typography and spacing.
- Responsive information density.
- Excellent mobile usability.
- Both outdoor light and premium dark themes.
- Accessible controls and chart alternatives.

Use WHOOP, Linear, Strava, and Apple Fitness as design-quality references without copying their interfaces.

Inspect the actual rendered implementation using browser tooling.

The UI/UX specialist must independently review the finished interface.

## 7. Engineering requirements

Separate analytics calculations from visual presentation.

Create reusable, testable analytical functions and appropriate data-access boundaries.

Avoid unnecessary database schema changes, dependencies, duplication, or architectural rewrites.

If a database migration is necessary, preserve all existing data and independently verify compatibility with older records.

Preserve:

- Existing tennis scoring rules.
- Undo functionality.
- Match persistence and recovery.
- Profile and onboarding behavior.
- Professional interface standards.
- Existing privacy and security controls.

Do not introduce paid APIs or cloud services.

Keep analytics local and deterministic.

## 8. Security and privacy

Follow the permanent CourtEdge security policy.

All development and testing must use synthetic data.

Maintain junior privacy protections and existing consent restrictions.

Do not expose personal information through charts, logs, screenshots, URLs, error messages, or external requests.

Ensure deleted records do not remain visible in analytics caches or summaries.

Do not restore insecure sharing functionality.

Keep public deployment blocked.

The Security Engineer must independently review new data-access and privacy-sensitive functionality.

## 9. Comprehensive verification

The QA Engineer must independently verify analytical correctness using known synthetic match records and expected calculations.

Cover applicable cases including:

- Empty databases.
- One match and multiple matches.
- Wins and losses.
- Ordinary and deciding-set tiebreaks.
- Canceled, forfeited, suspended, and abandoned matches.
- Missing historical data.
- Zero denominators.
- Duplicate or malformed records.
- Incorrect or missing classifications.
- Match deletion and analytics updates.
- Chronological ordering.
- Page reload and persistence.
- Light and dark themes.
- Mobile and desktop layouts.
- Keyboard navigation and accessibility.

Run the existing 17 regression tests and all newly added tests.

Ensure the package.json test command explicitly includes new test modules and remains compatible with Windows and Ubuntu Node.js 24.

Run all applicable quality and security checks, including:

- ESLint.
- TypeScript.
- Automated regression tests.
- Production webpack build.
- Source security scanning.
- Production bundle security scanning.
- Dependency auditing.
- Browser verification.
- Git diff checks.

Do not disable, bypass, or weaken any existing quality gate.

## 10. Autonomous execution

Proceed through the following stages without requiring repeated founder approval:

1. Requirements and data inspection.
2. Analytical measurement contract.
3. Architecture and UI/UX design.
4. Analytics implementation.
5. Frontend implementation.
6. Integration.
7. Independent specialist reviews.
8. Defect remediation.
9. Final verification.
10. Documentation and local commits.

The CTO must assign work, review results, resolve conflicting findings, and coordinate subsequent specialist tasks.

If a specialist identifies a defect, assign the responsible specialist to resolve it and obtain independent re-verification.

Do not stop after planning or intermediate milestones.

Escalate only decisions involving substantial scope changes, irreversible actions, external services, spending, genuine architectural blockers, or authorization outside this assignment.

Where unsupported analytics or unresolved risks prevent full implementation, deliver the safe supported functionality and explicitly document the limitation.

## 11. Progress persistence and resource management

Minimize unnecessary usage without sacrificing engineering quality.

Maintain a shared Phase 2 checkpoint containing:

- Assigned specialist tasks.
- Completed work.
- Implementation decisions.
- Modified files.
- Verification evidence.
- Outstanding defects.
- Pending reviews.
- Exact next execution step.

Save progress after each meaningful milestone.

Create appropriately scoped local Git commits after verification.

Another development environment must be able to resume if usage limits interrupt execution.

## 12. Permanent restrictions

- Computer vision remains indefinitely locked.
- Do not begin Phase 3.
- Do not integrate AI coaching APIs.
- Do not introduce paid services.
- Do not provision production infrastructure.
- Do not contact customers.
- Do not process real customer information.
- Do not deploy publicly.
- Do not restore insecure prototype functionality.
- Do not push to GitHub without separate authorization.
- Do not fabricate data, specialist participation, tests, or verification evidence.
- Maintain all existing commercial release blockers.

## 13. Final deliverables

Provide:

1. Completed Phase 2 functionality.
2. Actual specialist contributions.
3. Supported analytical metrics and their definitions.
4. Implementation and architecture summary.
5. Representative mobile and desktop screenshots.
6. Independent specialist review results.
7. Analytical, functional, and security test results.
8. Updated permanent project documentation.
9. Remaining limitations and unsupported analytics.
10. Local Git commit hashes.
11. Working localhost preview URL.
12. Recommended next development milestone.

I authorize this entire bounded Phase 2 assignment.

Use the specialist engineering organization extensively and autonomously. I should not need to manage individual employees or provide separate prompts for implementation, testing, reviewing, and fixing their work.

Begin immediately and continue through verified completion or a clearly documented blocker.
