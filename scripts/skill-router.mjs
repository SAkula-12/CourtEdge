import { argv, stdout } from 'node:process';
import { pathToFileURL } from 'node:url';

export const SKILL_ROUTES = [
  { skill: 'courtedge-scoring-change', patterns: [/scoring/i, /score/i, /tiebreak/i, /undo/i, /matchStore/i, /\bdb\.ts\b/i, /live sync/i] },
  { skill: 'courtedge-security-review', patterns: [/security/i, /vulnerab/i, /privacy/i, /consent/i, /PII/i, /auth/i, /secret/i, /storage/i, /sharing/i] },
  { skill: 'courtedge-verification', patterns: [/test/i, /lint/i, /typescript/i, /build/i, /verify/i, /quality/i, /regression/i] },
  { skill: 'courtedge-ui-delivery', patterns: [/\bUI\b/i, /\bUX\b/i, /theme/i, /responsive/i, /accessibility/i, /interface/i] },
];

export function routeInstruction(instruction) {
  const text = String(instruction ?? '');
  for (const route of SKILL_ROUTES) {
    if (route.patterns.some((pattern) => pattern.test(text))) return route.skill;
  }
  return 'courtedge-task-lifecycle';
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) {
  const instruction = argv.slice(2).join(' ');
  if (!instruction) {
    stdout.write('courtedge-task-lifecycle\n');
  } else {
    stdout.write(`${routeInstruction(instruction)}\n`);
  }
}
