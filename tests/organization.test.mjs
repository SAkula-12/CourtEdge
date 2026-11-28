import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { routeInstruction } from '../scripts/skill-router.mjs';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, win32 } from 'node:path';
import { assertNoSymlink, assertTargetAbsent, isSafeWorktreeName, isWithinWorktreeRoot } from '../scripts/worktree-paths.mjs';
import { runVerification } from '../scripts/verify.mjs';

test('skill router selects bounded CourtEdge skills', () => {
  assert.equal(routeInstruction('Fix the scoring undo edge case'), 'courtedge-scoring-change');
  assert.equal(routeInstruction('Review PII and consent'), 'courtedge-security-review');
  assert.equal(routeInstruction('Refine the responsive accessibility UI'), 'courtedge-ui-delivery');
  assert.equal(routeInstruction('Run tests lint and build'), 'courtedge-verification');
  assert.equal(routeInstruction('Coordinate this repository upgrade'), 'courtedge-task-lifecycle');
});

test('verification reports the first failed gate and retains its nonzero status', () => {
  const calls = [];
  const findings = [];
  const status = runVerification('full', (command, args) => {
    calls.push([command, ...args]);
    return { status: calls.length === 2 ? 7 : 0 };
  }, {
    log() {},
    error(message) { findings.push(JSON.parse(message)); },
  });

  assert.equal(status, 7);
  assert.deepEqual(calls.map((call) => call.slice(1)), [['test'], ['run', 'lint']]);
  assert.deepEqual(findings, [{
    event: 'verification_failed', profile: 'full', gate: 'lint',
    triageRole: 'courtedge-qa', exitCode: 7, signal: null, errorCode: null,
  }]);
});

test('engineering lifecycle fails closed when the verification child is interrupted', () => {
  const lifecycle = new URL('../scripts/engineering-lifecycle.mjs', import.meta.url);
  const result = spawnSync(process.execPath, ['--input-type=module', '-'], {
    encoding: 'utf8',
    input: `
      import childProcess from 'node:child_process';
      import { syncBuiltinESMExports } from 'node:module';
      childProcess.spawnSync = () => ({ status: null, signal: 'SIGTERM' });
      syncBuiltinESMExports();
      process.argv = [process.execPath, 'engineering-lifecycle.mjs', 'Verify an interrupted gate'];
      await import(${JSON.stringify(lifecycle.href)});
    `,
  });

  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.deepEqual(JSON.parse(result.stderr), {
    event: 'verification_failed', profile: 'quick', gate: 'regression',
    triageRole: 'courtedge-devops', exitCode: 1, signal: 'SIGTERM', errorCode: null,
  });
});

test('worktree names reject traversal and Windows path syntax', () => {
  for (const value of ['..', '.', '../escape', '..\\escape', 'nested/name', 'nested\\name', 'C:escape', 'C:\\escape', 'bad:name']) {
    assert.equal(isSafeWorktreeName(value), false, value);
  }
  assert.equal(isSafeWorktreeName('task-42_fix'), true);
  assert.equal(win32.isAbsolute('C:\\escape'), true);
});

test('worktree targets must be children of the managed worktree directory', () => {
  const root = resolve('repo');
  assert.equal(isWithinWorktreeRoot(root, join(root, '.courtedge', 'worktrees', 'task')), true);
  assert.equal(isWithinWorktreeRoot(root, join(root, '.courtedge', 'worktrees')), false);
  assert.equal(isWithinWorktreeRoot(root, join(root, 'other-worktree')), false);
  assert.equal(isWithinWorktreeRoot(root, join(root, '.courtedge', 'worktrees', '..', 'escape')), false);
});

test('worktree targets reject existing paths and symlink or junction parents', () => {
  const temp = mkdtempSync(join(tmpdir(), 'ce-worktree-paths-'));
  try {
    const managed = join(temp, '.courtedge', 'worktrees');
    mkdirSync(managed, { recursive: true });
    const target = join(managed, 'existing');
    mkdirSync(target);
    assert.throws(() => assertTargetAbsent(target, (path) => path === target), /existing worktree path/);
    assert.equal(isSafeWorktreeName('existing'), true);
    assert.equal(isWithinWorktreeRoot(temp, target), true);
    const link = join(temp, '.courtedge', 'redirect');
    symlinkSync(managed, link, process.platform === 'win32' ? 'junction' : 'dir');
    assert.throws(() => assertNoSymlink(link), /symlink|redirected/i);
    const targetLink = join(managed, 'linked');
    symlinkSync(target, targetLink, process.platform === 'win32' ? 'junction' : 'dir');
    assert.throws(() => assertNoSymlink(targetLink), /symlink|redirected/i);
    const dangling = join(managed, 'dangling');
    symlinkSync(join(temp, 'missing-target'), dangling, process.platform === 'win32' ? 'junction' : 'file');
    assert.throws(() => assertNoSymlink(dangling), /symlink|redirected/i);
    writeFileSync(join(target, 'keep.txt'), 'synthetic');
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
