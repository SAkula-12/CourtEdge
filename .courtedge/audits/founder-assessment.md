# CourtEdge product and business assessment

Prepared November 27, 2026 for Founder approval. Application baseline `5071aa5`. Computer vision remains indefinitely locked.

## Recommendation

Build toward a player-owned improvement record across matches and practice. Test a staged hybrid strategy with two routes into the same workflow. Independent competitive players can record a result, reflect, choose a practice goal, and revisit it at their next match. A parent or permitted observer can supply richer evidence, and a coach can help interpret it when invited. The player should receive value even when nobody else participates.

I originally prioritized adults because they offer a simpler setting for observing capture and repeat use. Coaches can recruit recurring players and judge whether a recap changes a lesson. Those are research advantages. They provide little evidence about who will ultimately pay, and coach recruitment can systematically exclude independent players. Adult validation cannot establish junior demand. Interview competitive juniors with appropriate permission, parents, and independent adults early. Use fictional records for family concepts until the youth pilot gates are met.

### Strategic alternatives

These are comparative hypotheses. No CourtEdge segment has demonstrated paid retention. Competitor offerings establish substitutes and price anchors only.

| Strategy | Demand and payer hypothesis | Differentiation and retention | Complexity, privacy and scale |
| --- | --- | --- | --- |
| Coach first | Coaches need preparation time savings. A coach pays if several clients benefit and review effort stays low. | Lesson follow-up supplies a natural return occasion. Existing coaching platforms compete and coach participation can bottleneck usage. | Moderate workflow complexity, multi-client access controls, efficient cohort recruitment but slower coach onboarding. Academies add roster, permission and procurement overhead. |
| Player first | Independent players want an actionable pattern even without a spectator. Individual willingness to pay for manual tracking is uncertain. | A private history spanning opponents, matches and practices can compound. In-match logging fatigue and generic score apps threaten retention. | Lowest initial complexity for local adult records. Direct distribution can scale but acquiring each player may cost more. Youth use introduces additional protections. |
| Junior and family first | Parents may pay for progress visibility and remote updates. The junior must also find feedback helpful and retain agency. | A parent can score while the junior plays. Spectator use can recur on match days, but family viewing alone says little about player improvement. | Highest early consent, sharing, event-rule and support burden. Clubs may recruit families efficiently, with seasonality and uneven observer availability. |
| Staged hybrid | Test independent-player, family and coach demand separately. Candidate payers are the adult player, parent and coach. | One player history supports solo reflection, optional observer evidence and invited feedback. Measure whether each addition earns its effort. | Moderate if the local player experience ships first. Simultaneous family, academy, wearable and cloud releases would multiply complexity. Add roles and sharing only after demand and permission gates. |

### Feature decisions

- **Prioritize longitudinal analytics.** Start with match outcomes, reliable point counts, completeness and one practice focus. Keep self-reported reflections separate from observed point histories. Revisit goals across matches and show sample sizes.
- **Test smartwatch scoring before native development.** Compare two-button input, correction time, missed points and comfort against phone-observer and post-match entry in permitted practices. Platform fragmentation, sync and event electronics rules make a watch requirement costly. A watch could improve solo capture if real players keep using it. [TennisKeeper watch workflow](https://www.tenniskeeperapp.com/support/applewatch.html) · [USTA rules](https://www.usta.com/content/dam/usta/2026-pdfs/2026-friend-at-court.pdf)
- **Postpone tournament recommendations.** Test manually whether families act on suggestions based on travel, schedule, cost and level. Defer integrations until reliable data rights and willingness to pay are established. Match Tennis already packages tournament tools. [Match Tennis](https://web.matchtennisapp.com/pricing/)
- **Postpone personalized AI coaching.** First compare a player-selected goal and a human-reviewed suggestion using the same evidence. Later test explainability, sparse-data handling, junior safeguards and incremental practice completion against a simple rules-based baseline.
- **Test optional practice challenges.** A weekly goal linked to a player's next session accommodates irregular schedules. Daily challenges merit investment only if they improve sustained practice beyond reminders. Remove punitive streak resets from the proposed product.
- **Postpone cross-device live viewing until repeated spectator demand.** Test private score updates independently of recap interest. Revocable read-only links and one authorized scorer come first. Multi-writer scoring and academy dashboards require separate evidence.
- **Remove fabricated performance insights, implied official ratings from self-reports, and default public junior discovery from product scope.** These undermine trust even at scale. Wearables, tournament guidance, personalization, and live viewing remain conditional opportunities. Computer vision remains indefinitely locked.

## Customer, buyer, and distribution

| Segment | Job and current substitute | Recommendation |
| --- | --- | --- |
| Independent coaches and coached competitive adult players | Turn observed match patterns into a lesson plan. Current substitutes include text messages, paper, memory, score apps, and coach platforms. | Coach-recruited research cohort. The coach is a distribution partner and possible payer, the player receives the benefit, and the observer captures evidence. Test coach time saved and player follow-through separately. |
| Competitive junior families and their coaches | Understand match progress between lessons, with an authorized parent or observer handling capture where permitted. | Promising next segment. Test demand with adult parents and coaches using fictional artifacts. A real youth pilot requires event permission, consent and privacy review, and demonstrated security controls. Adult practice behavior alone cannot validate youth demand. |
| Uncoached competitive and recreational adults | Preserve a score and identify one next-match goal. | Useful comparison group and post-match fallback. Generic scorekeeping faces existing products and low switching friction. |
| Schools, larger academies and event organizers | Manage teams, lineups, reporting and spectators. | Later. Institutional rules, purchasing, support and integration increase cost. Tournament-oriented live scoring already has established vendors. |
| Recruiters and broad instructional audiences | Evaluate players or find instruction. | Defer. CourtEdge's self-reported evidence cannot establish official results and a content library adds substantial production scope. |

Acquire through a few coaches who can bring multiple eligible matches. Ask what they currently use and what it costs in time before asking them to try CourtEdge. Measure pilot starts per recruited coach, usable recaps per active pair, and referral or second-player adoption after a useful recap. Count eligible match opportunities when measuring retention and report denominators and opt-outs. Viewer clicks and signups have limited value if observers stop logging matches.

Keep local scoring and basic recap available for discovery. Test paid continuation for recurring coach workflows or multi-player history only after users receive value. Test an adult player-paid offer separately if coach budgets prove weak. Avoid advertising or selling player data. Evaluate a bottom-up business case using the count of reachable coaches, active pairs per coach, paid continuation, observed revenue, onboarding and support time, payment fees, and infrastructure cost. Historical prices and market-size estimates are directional research inputs. There is no verified CourtEdge revenue, conversion, retention, acquisition cost, or margin baseline.

## Competitive position and potential defensibility

| Evidence from first-party sources | CourtEdge implication |
| --- | --- |
| Match Tennis lists enhanced live scoring stats and AI opponent reports. Tennis Math offers configurable manual tracking and a live scoreboard. | Basic stats, live links, and scouting are already available. Win the usability and next-practice comparison against actual alternatives. [Match Tennis](https://web.matchtennisapp.com/pricing/) · [Tennis Math](https://www.tennis-math.com/) |
| SwingVision offers video-derived match intelligence and Android tennis video import. | Compete for sessions where setup and review costs matter, and where useful insights can be supported by manual data. Compare time to a useful recap and data fidelity without claiming parity on shot tracking. [SwingVision release](https://blog.swing.vision/2026/11/18/whats-new-swing-intelligence-swing-score-android/) |
| CoachNow provides private athlete collaboration. Tennis-Ticker offers event live scoring, and GameChanger serves family viewers in adjacent sports. | Coach collaboration and spectator distribution have established precedents. A coach-ready tennis recap may still win on effort and relevance. [CoachNow](https://help.coachnow.io/en/articles/361978-what-is-a-space) · [Tennis-Ticker](https://tennis-ticker.biz/live-scoring/) · [GameChanger](https://help.gc.com/hc/en-us/articles/360039865532-Viewing-a-GameStream) |
| Verified UTR depends on verified providers and the Engage API requires partner approval. | Avoid claims of verified results and keep rating integration off the critical path. [Verified UTR](https://www.utrsports.net/pages/how-utr-works) · [Engage API](https://www.utrsports.net/pages/engage-api) |

The most plausible advantage is a repeatable workflow with an accurate record, transparent coverage, and a coach-selected action that carries into the next session. Over time, corrections with provenance, consistent metrics, and longitudinal match-to-practice history can give coaches a reason to stay. That advantage depends on behavior and switching economics. Keep records portable, private, and deletable. Defensibility should come from useful history and established coaching habits.

## Engineering and launch readiness

| Area | Assessment |
| --- | --- |
| Functionality | Gametime scoring, match setup, notes, local persistence, onboarding, and sharing shells are present. Analytics and Learn remain placeholders. Home actions and AI affordances are incomplete. The match dashboard uses simulated data. A pilot needs one clear entry and a real recap. [Architecture audit](02-technical-architecture.md) · [Browser audit](09-browser-verification.md) |
| UX | The winner, classification, and optional shot flow raises per-point effort. Preserve prominent undo, clear server and score state, accessible control sizes and labels, and useful error states. Validate thumb reach and glare outdoors. Historical browser findings only describe the tested viewports and session. [UI/UX audit](04-ui-ux.md) · [Browser audit](09-browser-verification.md) |
| Scoring and technical debt | The premature standard-set tiebreak branch, recovery assumptions, separately persisted writes, and timeline ordering are actionable defects. Verify selected formats, suspend and resume, and undo before pilot. The large scoring modules and historical lint backlog favor targeted fixes protected by regression coverage. [Scoring audit](03-scoring-and-fidelity.md) · [QA audit](07-qa-and-code-health.md) |
| Analytics | Use scores and count-based measures supported by captured fields. Mark skipped events and unknown tags, show counts, coverage and denominators, and keep short samples descriptive. Defer first-serve and return measures, composite pressure, causal tactical claims, and generated coaching until the inputs and interpretation are defensible. [Analytics audit](05-data-and-analytics.md) |
| Architecture and scalability | Keep IndexedDB local for early scoring. Browser-local broadcast does not provide durable cross-device sharing. If proven demand warrants sync, first use a single authorized writer, durable revisions, replay-safe operations, and a read-only audience. Choose infrastructure after testing reconnect, authorization, deletion, and cost constraints. [Architecture audit](02-technical-architecture.md) |
| Reliability and deployment | Offline storage alone cannot guarantee an offline reopen. Require a measured offline startup and recovery flow before promising it. The historical build/lint baseline remains historical. Regression automation and reproducible build checks should precede deployment. [DevOps audit](08-devops-and-pwa.md) · [QA audit](07-qa-and-code-health.md) |
| Security and privacy | Approval and sharing are prototypes. Keep public sharing, claim, email teaser, location, and minor records outside the first pilot. Establish data minimization, removal and export controls, retention, and clear consent boundaries. Any later public or youth release needs jurisdiction-specific review, security verification, and event permission. [Security audit](06-security-and-privacy.md) · [FTC COPPA guidance](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions) |

Player device use during competition is a material feasibility risk. Check each event's rules for observer recording, coaching and electronics. Default to post-match feedback and keep player phones off court in sanctioned settings unless allowed. [USTA Friend at Court](https://www.usta.com/content/dam/usta/2026-pdfs/2026-friend-at-court.pdf)

## Decisions on conflicting recommendations

| Conflict in the recovered reports | Recommended decision |
| --- | --- |
| Broad data capture versus courtside speed | Default to score and undo. Offer optional observer tags and post-match reflection. Separate coverage by input mode. Add capture fields only after a validated question requires them. |
| Local recap first versus live sharing as the growth engine | Test private concierge recaps and spectator interest in parallel. Make reliable capture and recap the first product dependency. If spectator demand is repeatable, start with revocable read-only sharing. Defer multi-writer scoring and guest claim. |
| Backend selection and sweeping refactors versus incremental reliability work | First pin the rules and persisted format, protect consistent writes and recovery, and add regression tests. Compare backend candidates against measured sync and privacy requirements after a sharing decision. |
| Deep analytics, AI and a lesson library versus practical feedback | Launch with evidence-linked counts, a short timeline, and a coach-selected next action. Treat automated recommendations and a self-serve content library as later hypotheses. |
| Families and school distribution versus consent and procurement costs | Start with consenting adults and independent coaches. Interview parents as adults. Add real youth or school cohorts only after distinct evidence and release gates. |
| Published competitor prices versus commercial confidence | Use real continuation offers and actual support costs. Preserve the historical pricing scenarios as hypotheses. Defer building subscription infrastructure until someone pays for the workflow. |

## Evidence and approval

This assessment consolidates all nine archived tracks. Product Strategy and Tech Lead provided focused second opinions. Decision-critical source checks and competitor corrections are in the [verification notes](evaluation-verification.md). No new build, device, field, security penetration, buyer, or paid pilot results were generated. The historical archive contains other claims that were unnecessary for this decision and remain unverified.

Approve comparative demand research and a bounded engineering foundation track in parallel. Use its results to decide whether to authorize work on a private adult pilot. See the [prioritized development roadmap](development-roadmap.md) for owners, dependencies, and go/no-go criteria.
