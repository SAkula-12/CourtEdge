import { spawnSync } from 'node:child_process';

const profile = process.argv[2] ?? 'quick';
if (!['quick', 'full'].includes(profile)) {
  throw new Error(`Unknown verification profile: ${profile}`);
}

const isWindows = process.platform === 'win32';
const commands = [
  [isWindows ? 'npm.cmd' : 'npm', ['test']],
  [isWindows ? 'npm.cmd' : 'npm', ['run', 'lint']],
  [isWindows ? 'npx.cmd' : 'npx', ['tsc', '--noEmit', '--incremental', 'false']],
  [isWindows ? 'npm.cmd' : 'npm', ['run', 'security:check']],
];

if (profile === 'full') {
  commands.push(
    [isWindows ? 'npx.cmd' : 'npx', ['next', 'build', '--webpack']],
    [isWindows ? 'npm.cmd' : 'npm', ['run', 'test:smoke']],
    [isWindows ? 'npm.cmd' : 'npm', ['run', 'security:check', '--', '--require-build']],
    [isWindows ? 'npm.cmd' : 'npm', ['audit', '--audit-level=high']],
  );
}

for (const [command, args] of commands) {
  console.log(`\n> ${command} ${args.join(' ')}`);
  const result = isWindows
    ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', [command, ...args].join(' ')], { stdio: 'inherit', env: process.env })
    : spawnSync(command, args, { stdio: 'inherit', env: process.env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

console.log(`\nVerification profile "${profile}" passed.`);
