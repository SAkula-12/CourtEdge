import { spawnSync } from 'node:child_process';
import { env } from 'node:process';

function run(command, args) {
  const sanitized = { ...env };
  for (const key of Object.keys(sanitized)) {
    if (/^(GH|GITHUB|AZURE|AWS|GOOGLE).*TOKEN/i.test(key) ||
        /(SECRET|PASSWORD|PRIVATE_KEY|CREDENTIAL)/i.test(key)) {
      delete sanitized[key];
    }
  }
  const isWindows = process.platform === 'win32';
  const result = isWindows
    ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', [command, ...args].join(' ')], { stdio: 'inherit', env: sanitized })
    : spawnSync(command, args, { stdio: 'inherit', env: sanitized });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const isWindows = process.platform === 'win32';
run('git', ['diff', '--cached', '--check']);
run(isWindows ? 'npm.cmd' : 'npm', ['run', 'security:check']);

const staged = spawnSync('git', ['diff', '--cached', '--name-only', '-z'], { encoding: 'utf8' });
if (staged.status !== 0) process.exit(staged.status ?? 1);
const names = staged.stdout.split('\0').filter(Boolean);
const relevant = names.some((name) =>
  /^(src|tests|scripts|package(-lock)?\.json|playwright\.config\.ts|\.github\/)/.test(name));

if (relevant) run(isWindows ? 'npm.cmd' : 'npm', ['test']);
