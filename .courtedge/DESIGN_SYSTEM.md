# CourtEdge Precision Athletic Design System

## Direction

CourtEdge uses the **Precision Athletic** visual system: original, composed, and performance-oriented. It combines the legibility and focus of professional analytics software with a compact courtside instrument feel. It does not copy or use proprietary branding, layouts, or assets from WHOOP, Linear, or Strava.

The interface is not a generic dashboard. Every surface exists to help a player, coach, parent, or spectator complete or understand a tennis task.

## Foundation palette

| Token | Hex | Use |
|---|---|---|
| `--ce-carbon` | `#101512` | Primary dark canvas |
| `--ce-graphite` | `#1B231F` | Raised dark surface |
| `--ce-court` | `#285D43` | Secondary green, selected structure, borders |
| `--ce-lime` | `#C5F45B` | Primary action, serving/active emphasis, meaningful highlights |
| `--ce-chalk` | `#F7F9F6` | Light canvas and high-emphasis text |
| `--ce-sage` | `#98A69D` | Secondary text and muted functional information |

### Semantic colors

| Role | Dark theme | Light/outdoor theme |
|---|---|---|
| Canvas | Carbon | Chalk |
| Surface 1 | `#171D19` | `#FFFFFF` |
| Surface 2 | `#202923` | `#EDF1EC` |
| Border | `#344139` | `#CAD3CC` |
| Primary text | Chalk | `#101512` |
| Secondary text | `#B8C3BC` | `#526159` |
| Primary action | Lime text on Court/Carbon | Court surface with Chalk text |
| Focus | Lime on dark; Court on light | `#285D43` |
| Success | `#70C98B` | `#287A49` |
| Warning | `#E0B65A` | `#7A5A12` |
| Danger | `#F08A83` | `#A63831` |
| Info | `#A9BDB0` | `#3E6652` |

Lime is reserved for one primary action or meaningful active state at a time. Do not use lime for decorative borders, large backgrounds, charts, or repeated badges.

## Theme modes

### Dark premium

Use on match analysis, settings, and extended evening use. Preserve high contrast and avoid translucent text. Carbon and graphite surfaces carry the hierarchy.

### Light outdoor

Use for high-sun match setup and scoring surfaces. The default implementation should provide a deliberate light mode with Chalk, white, Court Green, and strong slate text rather than an accidental browser or CSS color mismatch.

## Typography

- Preferred: Inter or Geist.
- Use a professional sans-serif with tabular numerals.
- Page title: 28-32 px desktop, 24 px mobile.
- Section title: 18-20 px.
- Body: 14-16 px.
- Metadata: 12-13 px.
- Score: 24-40 px with `font-variant-numeric: tabular-nums`.
- Avoid oversized marketing headings and repeated all-caps labels.

## Spacing and shape

- Use 4 px or 8 px spacing increments.
- Standard control height: 44 px minimum.
- Mobile primary actions: 48-56 px.
- Border radius: 6 px for controls and 8-12 px for cards, with 12 px as the maximum common radius.
- Prefer 1 px borders and flat surfaces.
- Avoid decorative shadows, glass effects, gradients, and large ambient glows.
- If a shadow is needed, use a restrained 0 8 px 24 px near-black shadow for dialogs only.

## Components

### Buttons

- Primary: lime fill with carbon text on dark surfaces; Court Green fill with chalk text on light surfaces.
- Secondary: surface fill, border, primary text.
- Danger: danger text on a danger-tinted surface.
- Icon-only controls: visible tooltip/title plus `aria-label`; minimum 44x44 px target.

### Inputs

- Explicit visible labels.
- 44 px minimum height.
- 1 px functional border.
- Visible focus ring with offset.
- Inline validation below the field.
- No placeholder-only labels.

### Choice controls

- Use native buttons with `aria-pressed`, or native radios/checkboxes.
- Selected state requires a visible fill/border and label/icon, not color alone.
- One chosen option is visually dominant within a fieldset.

### Cards

- Use one surface hierarchy, a restrained 1 px border, and consistent 16-24 px padding.
- Avoid repeated card grids or interchangeable dashboard templates.
- A card only earns a border if it groups a distinct concept or action.

### Status

- Loading: text plus a restrained progress indicator.
- Empty: explain what is absent and offer the only relevant action.
- Success: concise confirmation and visible status.
- Error: direct explanation and retry/recovery action.
- Unavailable: state the product boundary; never imply the service exists.

## Navigation

- Desktop: 240-256 px sidebar with clear active state and section labels.
- Tablet: preserve a usable two-column or compact navigation layout above 768 px.
- Mobile: fixed bottom navigation, 64-72 px high, with safe-area inset.
- Do not float a decorative assistant or marketing action over the bottom navigation.

## GameTime

- Preserve the current match rules and state engine.
- The point-winner controls are the primary action.
- Score, server, set/game state, undo, and save status remain visible.
- Optional notes and flags remain secondary to point confirmation.
- Use tabular numerals for sets, games, points, and statistical values.
- Announce score changes and save failures to assistive technology.
- Do not alter tennis state behavior as a visual-only change.

## Profile and onboarding

- Keep profile setup focused and progressive.
- Dialogs require role, title, initial focus, focus containment, Escape handling, and focus restoration.
- Junior fields and guardian boundaries remain local-only and unverifiable until backend consent exists.
- Never present a cloud-saved or guardian-verified state before infrastructure exists.

## Placeholder surfaces

- `/data` and `/learn` remain truthful phase placeholders.
- `/parent-approval`, `/claim-match`, live-score, live-view, dashboard, and teaser flows remain unavailable until secure backend infrastructure exists.
- Do not add fabricated analytics, leaders, streaks, coaching text, or social activity.

## Accessibility

- Normal text contrast at least 4.5:1.
- Large text and active controls at least 3:1.
- Touch targets at least 44x44 px.
- Visible keyboard focus.
- No meaning conveyed by color alone.
- Dialog and form semantics are mandatory.
- Respect `prefers-reduced-motion`.

## Anti-patterns

Do not use:

- Purple/blue AI gradients.
- Glassmorphism or glowing decorative surfaces.
- Repeated identical dashboard cards.
- Excessively rounded containers or pill controls.
- Random iconography or inconsistent button language.
- Decorative statistics or invented match insights.
- Large whitespace and exaggerated marketing headings.
- Ambient motion unrelated to an interaction.
