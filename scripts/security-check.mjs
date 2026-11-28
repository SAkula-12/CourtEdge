import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const requireBuild = process.argv.includes('--require-build');
const errors = [];
const warnings = [];

function walkFiles(dir, extensions) {
  const results = [];
  if (!existsSync(dir)) return results;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...walkFiles(full, extensions));
    } else if (!extensions || extensions.some((ext) => full.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

// 1. Secret & credential pattern scan across source/config/tests
const SECRET_PATTERNS = [
  { name: 'OpenAI-style / Stripe live key', regex: /\b(sk-[A-Za-z0-9]{20,}|sk_live_[A-Za-z0-9]{16,})\b/ },
  { name: 'GitHub PAT', regex: /\bghp_[A-Za-z0-9]{20,}\b/ },
  { name: 'Slack token', regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'AWS Access Key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Private key block', regex: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: 'Client-exposed secret env var', regex: /NEXT_PUBLIC_[A-Z0-9_]*(SECRET|API_KEY|KEY|TOKEN|PASSWORD|DATABASE_URL)/ },
];

const sourceFiles = [
  ...walkFiles(join(ROOT, 'src'), ['.ts', '.tsx', '.js', '.jsx', '.mjs']),
  ...walkFiles(join(ROOT, 'tests'), ['.ts', '.mjs', '.js']),
  ...walkFiles(join(ROOT, 'scripts'), ['.mjs', '.js']),
  join(ROOT, 'next.config.ts'),
  join(ROOT, 'package.json'),
].filter((f) => existsSync(f));

for (const file of sourceFiles) {
  const content = readFileSync(file, 'utf8');
  for (const { name, regex } of SECRET_PATTERNS) {
    if (regex.test(content)) {
      errors.push(`Potential ${name} detected in ${relative(ROOT, file)}`);
    }
  }
}

// 2. .env tracking check (catches any nested or variant .env* except .env.example)
try {
  const trackedEnv = execSync('git ls-files "*.env*" ":!.env.example"', {
    cwd: ROOT,
    encoding: 'utf8',
  }).trim();
  if (trackedEnv) {
    errors.push(`Tracked .env file(s) found in Git: ${trackedEnv}`);
  }
} catch {
  warnings.push('Could not run git ls-files check for .env files.');
}

// 3. Unsafe XSS / dynamic code execution sinks in src/
const UNSAFE_SINKS = [
  { name: 'dangerouslySetInnerHTML', regex: /dangerouslySetInnerHTML/ },
  { name: 'innerHTML assignment', regex: /\.innerHTML\s*=/ },
  { name: 'outerHTML assignment', regex: /\.outerHTML\s*=/ },
  { name: 'insertAdjacentHTML', regex: /insertAdjacentHTML\s*\(/ },
  { name: 'document.write', regex: /document\.write\s*\(/ },
  { name: 'javascript: URL', regex: /['"`]javascript:/i },
  { name: 'eval()', regex: /\beval\s*\(/ },
  { name: 'new Function()', regex: /new\s+Function\s*\(/ },
];

for (const file of walkFiles(join(ROOT, 'src'), ['.ts', '.tsx', '.js', '.jsx', '.mjs'])) {
  const content = readFileSync(file, 'utf8');
  for (const { name, regex } of UNSAFE_SINKS) {
    if (regex.test(content)) {
      errors.push(`Unsafe sink (${name}) found in ${relative(ROOT, file)}`);
    }
  }
}

// 4. API route console logging check (all console methods)
for (const file of walkFiles(join(ROOT, 'src', 'app', 'api'), ['.ts', '.tsx', '.js', '.mjs'])) {
  const content = readFileSync(file, 'utf8');
  if (/console\.(log|info|debug|warn|error)\s*\(/.test(content)) {
    errors.push(`Unredacted console logging in API route: ${relative(ROOT, file)}`);
  }
}

// 5. ADR-001 Computer Vision dependency & camera API lock check
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
const CV_PACKAGES = ['opencv', 'mediapipe', 'tensorflow', 'yolo', 'onnxruntime', 'tracking'];
for (const dep of Object.keys(allDeps)) {
  if (CV_PACKAGES.some((cv) => dep.toLowerCase().includes(cv))) {
    errors.push(`ADR-001 violation: CV-related dependency "${dep}" in package.json`);
  }
}
for (const file of walkFiles(join(ROOT, 'src'), ['.ts', '.tsx', '.js', '.jsx', '.mjs'])) {
  const content = readFileSync(file, 'utf8');
  if (/getUserMedia|navigator\.mediaDevices/.test(content)) {
    errors.push(`ADR-001 violation: camera/mediaDevices API reference in ${relative(ROOT, file)}`);
  }
}

// 6. Security headers verification in next.config.ts
const nextConfigContent = readFileSync(join(ROOT, 'next.config.ts'), 'utf8');
const REQUIRED_CONFIG_TOKENS = [
  'poweredByHeader: false',
  'Content-Security-Policy',
  'X-Content-Type-Options',
  'X-Frame-Options',
  'Referrer-Policy',
  'Permissions-Policy',
  'camera=()',
  'Strict-Transport-Security',
];
for (const token of REQUIRED_CONFIG_TOKENS) {
  if (!nextConfigContent.includes(token)) {
    errors.push(`Missing security configuration token "${token}" in next.config.ts`);
  }
}

// 7. Production client bundle secret scan (if .next/static exists)
const staticChunksDir = join(ROOT, '.next', 'static');
if (existsSync(staticChunksDir)) {
  const bundleFiles = walkFiles(staticChunksDir, ['.js']);
  for (const file of bundleFiles) {
    const content = readFileSync(file, 'utf8');
    if (/AUTH_SECRET|EMAIL_PROVIDER_API_KEY|PRIVATE KEY-----/.test(content)) {
      errors.push(`Potential server secret reference in client bundle: ${relative(ROOT, file)}`);
    }
  }
} else if (requireBuild) {
  errors.push('.next/static is required under --require-build; run production build first.');
} else {
  warnings.push('.next/static not present; run production build before final bundle scan.');
}

if (warnings.length > 0) {
  console.warn('Security check warnings:');
  for (const w of warnings) console.warn(`  - ${w}`);
}

if (errors.length > 0) {
  console.error('Security check FAILED:');
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(`Security check PASSED (${sourceFiles.length} source/config files scanned, 0 violations).`);
