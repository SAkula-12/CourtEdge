import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { assertNoSymlink, assertTargetAbsent, isSafeWorktreeName, isWithinWorktreeRoot } from './worktree-paths.mjs';

const root = realpathSync(process.cwd());
const [action, name, startPoint = 'HEAD'] = process.argv.slice(2);

function git(args, options = {}) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', stdio: options.stdio ?? 'pipe' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error((result.stderr || result.stdout || `git ${args.join(' ')}`).trim());
  return result.stdout?.trim() ?? '';
}

function assertWorktreeParentIsReal() {
  const metadataRoot = resolve(root, '.courtedge');
  const worktreeRoot = resolve(metadataRoot, 'worktrees');
  assertNoSymlink(metadataRoot);
  assertNoSymlink(worktreeRoot);
}

function targetFor(name) {
  if (!isSafeWorktreeName(name)) throw new Error('Worktree name must be a single safe path segment.');
  assertWorktreeParentIsReal();
  const target = resolve(root, '.courtedge', 'worktrees', name);
  if (!isWithinWorktreeRoot(root, target)) throw new Error(`Refusing worktree path outside managed root: ${target}`);
  assertNoSymlink(target);
  return target;
}

if (action === 'list') {
  process.stdout.write(git(['worktree', 'list', '--porcelain']) + '\n');
  process.exit(0);
}

if (!name) throw new Error(`Usage: node scripts/worktree.mjs ${action ?? '<create|remove>'} <name> [base]`);
if (action === 'create') {
  const target = targetFor(name);
  assertTargetAbsent(target, existsSync);
  const branch = `courtedge/${name}`;
  mkdirSync(resolve(root, '.courtedge', 'worktrees'), { recursive: true });
  git(['worktree', 'add', '-b', branch, target, startPoint], { stdio: 'inherit' });
  process.stdout.write(`${target}\n`);
} else if (action === 'remove') {
  const target = targetFor(name);
  if (!existsSync(target)) throw new Error(`Worktree not found: ${target}`);
  const status = execFileSync('git', ['-C', target, 'status', '--porcelain'], { encoding: 'utf8' }).trim();
  if (status) throw new Error(`Refusing to remove dirty worktree: ${target}`);
  git(['worktree', 'remove', target], { stdio: 'inherit' });
  git(['worktree', 'prune']);
} else {
  throw new Error(`Unknown action: ${action}`);
}
