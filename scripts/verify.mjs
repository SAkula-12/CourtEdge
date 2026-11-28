import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const isWindows = process.platform === 'win32';
const npm = isWindows ? 'npm.cmd' : 'npm';
const npx = isWindows ? 'npx.cmd' : 'npx';
const commands = [
  ['regression', 'courtedge-qa', npm, ['test']],
  ['lint', 'courtedge-qa', npm, ['run', 'lint']],
  ['types', 'courtedge-qa', npx, ['tsc', '--noEmit', '--incremental', 'false']],
  ['source-security', 'courtedge-security', npm, ['run', 'security:check']],
  ['build', 'courtedge-devops', npx, ['next', 'build', '--webpack']],
  ['browser', 'courtedge-qa', npm, ['run', 'test:smoke']],
  ['build-security', 'courtedge-security', npm, ['run', 'security:check', '--', '--require-build']],
  ['dependency-audit', 'courtedge-security', npm, ['audit', '--audit-level=high']],
];

function runCommand(command, args) {
  const options = { stdio: 'inherit', env: process.env };
  return isWindows
    ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', [command, ...args].join(' ')], options)
    : spawnSync(command, args, options);
}

export function runVerification(profile, execute = runCommand, report = console) {
  if (!['quick', 'full'].includes(profile)) {
    throw new Error(`Unknown verification profile: ${profile}`);
  }
  const gates = profile === 'quick' ? commands.slice(0, 4) : commands;
  for (const [gate, triageRole, command, args] of gates) {
    report.log(`\n> ${command} ${args.join(' ')}`);
    const { status, signal, error } = execute(command, args);
    if (status === 0 && !error && !signal) continue;
    const exitCode = status || 1;
    report.error(JSON.stringify({
      event: 'verification_failed',
      profile,
      gate,
      triageRole: error || signal ? 'courtedge-devops' : triageRole,
      exitCode,
      signal: signal ?? null,
      errorCode: error?.code ?? null,
    }));
    return exitCode;
  }
  report.log(`\nVerification profile "${profile}" passed.`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = runVerification(process.argv[2] ?? 'quick');
}
