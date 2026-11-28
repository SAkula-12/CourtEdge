import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import nextConfig from '../next.config.ts';
import { isValidSyncEnvelope } from '../src/lib/syncValidation.ts';
import {
  runSecurityCheck,
  scanContentForSecrets,
  scanContentForUnsafeSinks,
} from '../scripts/security-check.mjs';

test('next.config.ts disables X-Powered-By and configures required HTTP security headers', async () => {
  assert.equal(nextConfig.poweredByHeader, false);
  assert.equal(typeof nextConfig.headers, 'function');

  const headerRules = await nextConfig.headers();
  assert.ok(Array.isArray(headerRules) && headerRules.length > 0);

  const rootRule = headerRules.find((r) => r.source === '/:path*');
  assert.ok(rootRule, 'Expected /:path* security header rule');

  const headerMap = new Map(rootRule.headers.map((h) => [h.key, h.value]));
  assert.equal(headerMap.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(headerMap.get('X-Frame-Options'), 'DENY');
  assert.equal(headerMap.get('Referrer-Policy'), 'strict-origin-when-cross-origin');
  assert.equal(headerMap.get('Cross-Origin-Opener-Policy'), 'same-origin');
  assert.equal(headerMap.get('Cross-Origin-Resource-Policy'), 'same-origin');
  assert.equal(headerMap.get('X-DNS-Prefetch-Control'), 'off');

  const permissions = headerMap.get('Permissions-Policy') ?? '';
  assert.ok(permissions.includes('camera=()'), 'ADR-001 requires camera=() in Permissions-Policy');
  assert.ok(permissions.includes('microphone=(self)'));
  assert.ok(permissions.includes('geolocation=()'));

  const csp = headerMap.get('Content-Security-Policy') ?? '';
  assert.ok(csp.includes("default-src 'self'"));
  assert.ok(csp.includes("object-src 'none'"));
  assert.ok(csp.includes("frame-ancestors 'none'"));
  assert.ok(csp.includes("base-uri 'self'"));
  assert.ok(csp.includes("form-action 'self'"));
  assert.ok(csp.split('; ').includes("connect-src 'self'"));
});

test('next.config.ts production mode enables HSTS, upgrade-insecure-requests, and omits unsafe-eval', async () => {
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    const { default: prodConfig } = await import(`../next.config.ts?prod=${Date.now()}`);
    const rules = await prodConfig.headers();
    const rootRule = rules.find((r) => r.source === '/:path*');
    const headerMap = new Map(rootRule.headers.map((h) => [h.key, h.value]));

    assert.equal(headerMap.get('Strict-Transport-Security'), 'max-age=31536000; includeSubDomains');
    const csp = headerMap.get('Content-Security-Policy') ?? '';
    assert.ok(csp.includes('upgrade-insecure-requests'));
    assert.equal(csp.includes("'unsafe-eval'"), false);
  } finally {
    process.env.NODE_ENV = prevEnv;
  }
});

test('isValidSyncEnvelope accepts valid state and rejects malformed or injected payloads', () => {
  const validEnvelope = {
    type: 'SYNC_STATE',
    sessionId: 'sess-123',
    state: {
      matchId: 'match-123',
      setup: { playerName: 'Alex', opponentName: 'Sam' },
      score: {
        playerPoints: 15,
        opponentPoints: 0,
        playerGames: 2,
        opponentGames: 1,
        playerSets: 0,
        opponentSets: 0,
        currentServer: 'PLAYER',
        isTiebreak: false,
        isMatchTiebreak: false,
        isDeuce: false,
        advantage: null,
      },
      targetGames: 6,
      pointsInGame: 1,
      setsPlayed: [{ playerGames: 6, opponentGames: 4 }],
      pendingDecision: null,
      phase: 'PLAYING',
      courtSide: 'AD',
      pressureContext: null,
    },
  };

  assert.equal(isValidSyncEnvelope(validEnvelope), true);

  // Reject non-string setup names
  const badSetup = structuredClone(validEnvelope);
  badSetup.state.setup.playerName = { bad: true };
  assert.equal(isValidSyncEnvelope(badSetup), false);

  // Reject NaN score
  const badScore = structuredClone(validEnvelope);
  badScore.state.score.playerPoints = Number.NaN;
  assert.equal(isValidSyncEnvelope(badScore), false);

  // Reject invalid server enum
  const badServer = structuredClone(validEnvelope);
  badServer.state.score.currentServer = 'ADMIN';
  assert.equal(isValidSyncEnvelope(badServer), false);

  // Reject array payload, oversized sessionId, and Infinity score
  assert.equal(isValidSyncEnvelope([]), false);
  const longSession = structuredClone(validEnvelope);
  longSession.sessionId = 's'.repeat(129);
  assert.equal(isValidSyncEnvelope(longSession), false);
  const infScore = structuredClone(validEnvelope);
  infScore.state.score.opponentPoints = Number.POSITIVE_INFINITY;
  assert.equal(isValidSyncEnvelope(infScore), false);
});

test('security scanner fails on synthetic secret exposure and unsafe XSS sinks', () => {
  const syntheticOpenAi = 'const k = "' + 'sk-' + 'AbCdEfGhIjKlMnOpQrStUvWxYz' + '";';
  const syntheticGhPat = 'const t = "' + 'ghp_' + '1234567890abcdefghijklmnop' + '";';
  const syntheticPublicKey = 'process.env.' + 'NEXT_PUBLIC_' + 'STRIPE_SECRET';

  assert.ok(scanContentForSecrets(syntheticOpenAi, 'fixture.ts').length > 0);
  assert.ok(scanContentForSecrets(syntheticGhPat, 'fixture.ts').length > 0);
  assert.ok(scanContentForSecrets('sk-' + 'proj-' + 'Synthetic_Test_Value_1234567890', 'payload.js').length > 0);
  assert.ok(scanContentForSecrets('github_' + 'pat_' + 'SyntheticExampleValue123456789', 'workflow.yml').length > 0);
  assert.ok(scanContentForSecrets('postgresql:' + '//fixture:example@localhost/db', 'fixture.md').length > 0);
  assert.ok(scanContentForSecrets(syntheticPublicKey, 'fixture.ts').length > 0);
  assert.equal(scanContentForSecrets('const safe = "NEXT_PUBLIC_APP_ENV";', 'fixture.ts').length, 0);

  assert.ok(scanContentForUnsafeSinks('<div dangerouslySetInnerHTML={{__html: x}} />', 'fixture.tsx').length > 0);
  assert.ok(scanContentForUnsafeSinks('el.innerHTML = userInput;', 'fixture.ts').length > 0);
  assert.ok(scanContentForUnsafeSinks('eval(payload);', 'fixture.ts').length > 0);
});

test('security scanner checks both staged blobs and working-tree content', () => {
  const root = mkdtempSync(join(tmpdir(), 'courtedge-security-'));
  const index = join(root, '.git', 'test-index');
  const previousIndex = process.env.GIT_INDEX_FILE;

  try {
    execFileSync('git', ['init', '-q'], { cwd: root });
    process.env.GIT_INDEX_FILE = index;
    writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: {}, devDependencies: {} }));
    writeFileSync(
      join(root, 'next.config.ts'),
      [
        'poweredByHeader: false',
        'Content-Security-Policy',
        'X-Content-Type-Options',
        'X-Frame-Options',
        'Referrer-Policy',
        'Permissions-Policy',
        'camera=()',
        'Strict-Transport-Security',
      ].join('\n'),
    );

    const fixture = join(root, 'fixture.ts');
    const syntheticToken = 'const token = "' + 'ghp_' + '1234567890abcdefghijklmnop' + '";';
    writeFileSync(fixture, syntheticToken);
    execFileSync('git', ['add', '--', 'fixture.ts'], { cwd: root });
    writeFileSync(fixture, 'const token = "safe";');

    const stagedFindings = runSecurityCheck({ root }).errors;
    assert.ok(
      stagedFindings.some((finding) => finding.includes('Potential GitHub token detected') && finding.includes('(index)')),
      'Expected the staged blob to be scanned even when its working-tree contents differ',
    );

    writeFileSync(fixture, 'const token = "safe";');
    execFileSync('git', ['add', '--', 'fixture.ts'], { cwd: root });
    writeFileSync(fixture, syntheticToken);

    const workingTreeFindings = runSecurityCheck({ root }).errors;
    assert.ok(
      workingTreeFindings.some((finding) => finding.includes('Potential GitHub token detected') && finding.includes('(working tree)')),
      'Expected working-tree contents to remain covered',
    );
  } finally {
    if (previousIndex === undefined) {
      delete process.env.GIT_INDEX_FILE;
    } else {
      process.env.GIT_INDEX_FILE = previousIndex;
    }
    rmSync(root, { recursive: true, force: true });
  }
});
