# CourtEdge Precision Athletic interface

This is the shared design standard for Codex, Antigravity, and GitHub Copilot. Start with the tennis task. Design the reading and action order before choosing treatments. Compare the browser output against the standards below before merging UI changes.

## Visual foundations

| Role | Dark | Light |
| --- | --- | --- |
| Canvas | Carbon · #101512 | Chalk · #F7F9F6 |
| Base surface | #191F1B | White · #FFFFFF |
| Raised surface | #232C26 | #EAF0E9 |
| Text | Chalk · #F7F9F6 | Carbon · #101512 |
| Secondary text | #AEBCB2 | #48574D |
| Divider | #35433A | #C9D4CA |
| Control outline | #687A6D | #78887C |
| Action | Performance Lime · #C5F45B | Court Green · #285D43 |
| Action text | Carbon · #101512 | White · #FFFFFF |
| Focus | Performance Lime · #C5F45B | #24583F |
| Success | #82D4A1 | #23603F |
| Warning | #F2C477 | #70500D |
| Danger | #FF9D95 | #9B302B |

Source tokens live in [globals.css](../src/app/globals.css). Graphite Green (#1B231F) and Muted Sage (#98A69D) remain brand references. Application components use semantic tokens. A divider has a different contrast requirement from a control outline. Text needs 4.5:1 for ordinary text and 3:1 for large text. Control boundaries and focus indications need 3:1 against adjacent colors when needed to identify state. Include text and/or an icon when color carries meaning. Use the strong accent for the primary action, current navigation and meaningful score signals.

Use the existing Inter face, tabular lining figures for scores and timers, one page title at 24–32px, section headings at 16–20px, body at 14–16px, and supporting metadata at 12–13px. Keep weights around 400–650. Use 4px and 8px spacing increments, 6px controls and 8–10px grouped surfaces. Use flat rows before adding a bordered panel.

## Surface and interaction standards

- The desktop rail is 184px from 768px upward. Mobile uses a compact brand bar and bottom navigation with a safe area inset. Keep current navigation recognizable by text and shape. Reserve room for navigation during scoring.
- Home starts with match setup or resume and shows up to five real records from this browser. Use separate loading, empty and error messages. Keep Home activity read only and omit player identifiers.
- Score displays use a semantic score table with stable columns for sets, games, and points and a textual server indication. Both point winners have equal visual weight. Undo stays in a predictable location. Optional notes and history follow the scoring controls.
- Set up a match with labeled native controls, clear validation, existing defaults and optional advanced rules. Keep scoring intents, event callbacks and persistence boundaries traceable.
- Settings use labeled rows. Destructive controls belong in their own section and require an explicit confirmation with a safe default. Use a native modal when appropriate, render relevant alerts inside it, handle Escape, and return focus when closing. Mandatory scoring decisions require resolution.
- Onboarding uses a short progress indicator, required and optional cues, and consent copy based on actually supported privacy controls.
- Primary, secondary and destructive buttons use shared classes. Give actions feedback for hover, focus, active, disabled and in-flight states as applicable. Use at least 44px for important touch targets.
- Provide accessible names for fields and icon-only actions. Mark disclosures with native semantics or expanded state. Keep keyboard focus visible through workflows and respect reduced motion.
- The initial theme follows the device setting. The theme toggle overrides it for the current browser document. Light uses a dark green accent and readable text for bright environments.
- Unavailable routes state the boundary in plain language and link to a working next action. Privacy restrictions, disabled collaboration, local storage behavior and security release gates remain governed by [SECURITY_POLICY](SECURITY_POLICY.md).

## Prohibited patterns

No ornamental gradients, neon glow, glass effects, over-rounded containers, floating nested cards, repeated feature grids, marketing banners in working screens, sparkle or emoji icons, gratuitous badges, or animation for decoration. Never present fabricated statistics, performance progress, recommendations, sync, or consent. Use the existing icon set for recognizable actions and statuses.

## Review

Provide rendered evidence for major flows at 375, 390, 768, 1024 and 1440px and both themes. Check loading, empty, error and populated states as applicable. Exercise setup, point recording, undo, recovery, keyboard focus and destructive confirmation, and check horizontal scrolling. Use a synthetic browser profile. Document verification limits in the checkpoint. Do not use a passing smoke test as evidence of full accessibility conformance.

The redesign drew on navigation consistency from [Linear](https://linear.app/now/behind-the-latest-design-refresh), concise sport records from [Strava](https://support.strava.com/en-us/articles/15402077-training-log), a strong primary measure from [WHOOP](https://support.whoop.com/s/article/WHOOP-Strain), and emphasis on current activity metrics from [Apple Fitness+](https://support.apple.com/en-sg/guide/fitness-plus/apd12f665e17/1.0/ios/1.0).
