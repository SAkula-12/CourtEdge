import { isAbsolute, relative, resolve, sep } from 'node:path';
import { lstatSync, realpathSync } from 'node:fs';

export function isSafeWorktreeName(name) {
  return /^[A-Za-z0-9._-]+$/.test(name) && name !== '.' && name !== '..';
}

export function isWithinWorktreeRoot(repositoryRoot, target) {
  const worktreeRoot = resolve(repositoryRoot, '.courtedge', 'worktrees');
  const rel = relative(worktreeRoot, resolve(target));
  return rel !== '' && rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel);
}

export function assertNoSymlink(path) {
  let stats;
  try {
    stats = lstatSync(path);
  } catch (error) {
    if (error?.code === 'ENOENT') return;
    throw error;
  }
  if (stats.isSymbolicLink()) throw new Error(`Refusing symlink or junction: ${path}`);
  if (realpathSync(path) !== resolve(path)) throw new Error(`Refusing redirected path: ${path}`);
}

export function assertTargetAbsent(path, exists) {
  if (exists(path)) throw new Error(`Refusing unsafe or existing worktree path: ${path}`);
}
