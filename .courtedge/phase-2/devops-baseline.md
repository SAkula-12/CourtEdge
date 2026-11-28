DevOps baseline inspection complete at commit `dfc2652` (no files modified).

### 1. Exact Baseline Check Outputs at `dfc2652`
Environment: Windows (`Node v26.13.1`, `npm 11.20.0`), `.next/static` present locally.
- **`npm.cmd run lint`** (`eslint`): **PASSED** (exit code `0`, 0 errors, 0 warnings; clean output).
- **`npm.cmd test`** (`node --test tests/privacy.test.mjs tests/scoring.test.mjs tests/security.test.mjs`): **PASSED** (exit code `0`; `17` tests, `17` pass, `0` fail, `0` skipped, `duration_ms 737.419`; emits non-fatal `[MODULE_TYPELESS_PACKAGE_JSON]` warnings when Node reparses `.ts` files).
- **`.\node_modules\.bin\tsc.cmd --noEmit --incremental false`**: **PASSED** (exit code `0`, no output).
- **`npm.cmd run security:check`** (`node scripts/security-check.mjs`): **PASSED** (exit code `0`; `Security check PASSED (141 source/config files scanned, 0 violations).`).

CI context observed in `.github/workflows/security.yml` (Node `24` on `ubuntu-latest`): runs `npm run security:check` -> `npm ci` -> `npm run lint` -> `npx tsc --noEmit --incremental false` -> `npm test` -> `npx next build --webpack` -> `npm run security:check -- --require-build` -> `npm audit --audit-level=high`.

---

### 2. Phase 2 DevOps Changes & Compatibility Findings

1. **Test script update (`package.json`):**
   - Per commit `bde7081`, `node --test tests` fails under Node 24 on Ubuntu (`tests` resolves as a module path) and shell globs differ across Windows/Linux.
   - When `tests/analytics.test.mjs` is introduced, DevOps must update `package.json` `"test"` explicitly to:
     `node --test tests/privacy.test.mjs tests/scoring.test.mjs tests/security.test.mjs tests/analytics.test.mjs`
   - Adding a new route (`/data/[matchId]`) also requires running `npx next build --webpack` + `npm.cmd run security:check -- --require-build` during verification (matching CI).

2. **Dependencies (`package.json`):**
   - **No new dependencies are needed.** Current dependencies (`dexie`, `lucide-react`, `next`, `react`, `react-dom`, `react-qr-code`, `zustand`) already cover IndexedDB queries and icons.
   - Zero-dependency React `<svg>` charts avoid third-party charting bloat, React 19 peer-dependency friction, and `npm audit --audit-level=high` exposure, and preserve ADR-001/lean-bundle rules.

3. **`next.config.ts` CSP & `scripts/security-check.mjs` interaction with `/data` and `/data/[matchId]`:**
   - **`next.config.ts` headers (`source: "/:path*"`):** Automatically applies to existing `src/app/data/page.tsx` and any new `/data/[matchId]` route.
     - `script-src 'self' 'unsafe-inline'` (with `'unsafe-eval'` stripped when `NODE_ENV === "production"`) and `style-src 'self' 'unsafe-inline'` support Next.js App Router scripts, Tailwind classes, and React inline `style={...}` props on SVG chart elements without CSP errors.
     - `connect-src 'self'`, `img-src 'self' data: blob:`, `font-src 'self' data:`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, and `Permissions-Policy: camera=(), microphone=(self), geolocation=(), payment=(), usb=()` keep `/data` and `/data/[matchId]` strictly self-origin/offline-first (no external CDN scripts/styles/fonts or external network calls).
   - **`scripts/security-check.mjs`:**
     - Walks all `.ts/.tsx/.js/.jsx/.mjs` files under `src/` (covering `/data`, `/data/[matchId]`, and `src/lib/*`) for unsafe XSS sinks (`dangerouslySetInnerHTML`, `.innerHTML =`, `.outerHTML =`, `insertAdjacentHTML(`, `document.write(`, `javascript:`, `eval(`, `new Function(`) and ADR-001 camera APIs (`getUserMedia`, `navigator.mediaDevices`).
     - Therefore, Phase 2 SVG charts must be built with declarative React JSX `<svg>` elements (never `dangerouslySetInnerHTML` or `.innerHTML`), and any export/link helper must avoid `javascript:` URLs.
     - In CI (`--require-build`), `.next/static` chunks emitted for `/data` and `/data/[matchId]` are also scanned for secret patterns and server secret tokens (`AUTH_SECRET`, `EMAIL_PROVIDER_API_KEY`, `PRIVATE KEY-----`).
