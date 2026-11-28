import { spawnSync } from 'node:child_process';
import { routeInstruction } from './skill-router.mjs';

const args = process.argv.slice(2);
const instruction = args.find((arg) => !arg.startsWith('--')) ?? '';
const dryRun = args.includes('--dry-run');
const profileArg = args.find((arg) => arg.startsWith('--verify='));
const profile = profileArg?.split('=', 2)[1] ?? 'quick';
const skill = routeInstruction(instruction);

console.log(JSON.stringify({
  instruction: instruction || 'No instruction supplied',
  selectedSkill: skill,
  baseline: 'Existing assignment checkpoint and live worktree',
  exclusions: ['Phase 3', 'computer vision', 'public deployment', 'push', 'paid services'],
  gates: ['Tech Lead where architectural', 'QA for implementation', 'Security for sensitive scope'],
}, null, 2));

if (dryRun) {
  console.log('\nLifecycle dry-run complete; no commands, commits, or push executed.');
  process.exit(0);
}

if (!['quick', 'full'].includes(profile)) throw new Error(`Unknown verification profile: ${profile}`);
const isWindows = process.platform === 'win32';
const command = isWindows ? 'npm.cmd' : 'npm';
const result = isWindows
  ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `${command} run verify:${profile}`], { stdio: 'inherit', env: process.env })
  : spawnSync(command, ['run', `verify:${profile}`], { stdio: 'inherit', env: process.env });
if (result.error) throw result.error;
process.exit(result.status ?? 0);
