# CourtEdge Coding Conventions

> All agents must follow these conventions when writing code for CourtEdge.

## TypeScript

- Strict mode enabled. No `any` types unless unavoidable (document why).
- Use interfaces for object shapes, type aliases for unions/primitives.
- All function parameters and return types must be explicitly typed.
- Use enums sparingly — prefer union string literal types (following existing `ScoringFormat`, `ThirdSetFormat` patterns).
- Import types with `import type { ... }` when only used for type checking.

## React / Next.js

- **Client components:** Add `'use client'` at the very top, before all imports.
- **Server components:** Default for pages that don't need interactivity.
- **Hooks:** Follow Rules of Hooks strictly. Complete dependency arrays. Clean up effects.
- **State:** Use Zustand stores for shared state. Use `useState`/`useReducer` for local state only.
- **Props:** Define explicit prop interfaces. Use `Readonly<{ ... }>` for component props.
- **Keys:** Use stable, unique keys for lists. Never use array index as key for dynamic lists.
- Read `node_modules/next/dist/docs/` before using ANY Next.js API.

## Styling (Tailwind CSS ^4)

### Design Tokens
```
Background:     bg-slate-950 (page), bg-slate-800/50 (cards), bg-slate-700/50 (inputs)
Text:           text-slate-100 (primary), text-slate-400 (secondary), text-white (emphasis)
Accent:         emerald-600 (primary buttons), emerald-400/teal-300 (gradients)
Borders:        border-slate-700/50 (cards), border-slate-600 (inputs)
Danger:         red-600, red-400 (text), red-500/30 (borders)
Warning:        amber-500, amber-400
Success:        emerald-500, emerald-400
```

### Component Patterns
```
Card:           bg-slate-800/50 rounded-2xl border border-slate-700/50 p-6
Button Primary: bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl px-6 py-3 font-semibold
Button Secondary: bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-xl
Button Danger:  bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-500/30
Input:          bg-slate-700/50 border border-slate-600 rounded-xl px-4 py-3 text-white
Section Title:  text-2xl font-bold text-white mb-6
Gradient Text:  bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent
```

### Responsive Design
- Mobile-first: base styles for phone (375px+)
- `md:` breakpoint for tablet/desktop (768px+)
- Navigation: bottom bar on mobile, sidebar on desktop (see Navigation.tsx)
- Main content: `md:ml-64 pb-20 md:pb-0` to account for navigation

## File Organization

```
src/app/[route]/page.tsx       — Route pages
src/components/[feature]/      — Feature-specific components
src/components/[Shared].tsx    — Shared components at root level
src/hooks/use[Name].ts         — Custom hooks
src/lib/[name].ts              — Utility functions and services
src/models/types.ts            — All domain types (single file)
src/stores/[name]Store.ts      — Zustand stores
```

## Naming Conventions
- **Files:** PascalCase for components (`MatchSetupForm.tsx`), camelCase for utilities (`db.ts`)
- **Components:** PascalCase (`ScoringInterface`)
- **Hooks:** camelCase with `use` prefix (`useLiveMatch`)
- **Stores:** camelCase with `Store` suffix (`matchStore`)
- **Types/Interfaces:** PascalCase (`PlayerProfile`, `PointClassification`)
- **Enums:** PascalCase name, UPPER_SNAKE_CASE values

## Git Conventions
- Branch names: `feature/[name]`, `fix/[name]`, `refactor/[name]`
- Commit messages: Conventional Commits format
  - `feat: add match history filtering`
  - `fix: correct tiebreak server rotation`
  - `refactor: extract point classification logic`
  - `chore: update dependencies`
  - `docs: add analytics API documentation`

## Environment
- Windows development machine
- Use `npm.cmd` (not `npm`, not `npx` directly for scripts)
- PowerShell: use `;` not `&&` for command chaining
- Production build: `npx next build --webpack` (Turbopack fails)
- Dev server: `npm.cmd run dev` (Turbopack OK for dev)

## Offline-First Requirements
- All features must work without network connectivity
- Data persisted in IndexedDB via Dexie
- No external API calls in core functionality
- BroadcastChannel for same-browser tab communication (not cross-device)
- Future: sync layer for cloud backup (not yet implemented)

## Interface delivery gate

For changes to visible CourtEdge screens, follow the shared [Precision Athletic design standard](DESIGN_SYSTEM.md). Review current browser rendering before substantial redesigns. Require rendered evidence across mobile and desktop, both themes, keyboard focus and relevant interaction states. Use synthetic records for screenshots. This applies to Antigravity, Codex and GitHub Copilot under the same privacy and release gates.
