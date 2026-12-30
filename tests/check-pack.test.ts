import { describe, expect, it } from 'vitest';
import { shipProblems } from '../scripts/check-pack.js';

const REQUIRED = [
  'lib/cli/validate.js',
  'bin/flow-tower.js',
  'skills/flow-tower/SKILL.md',
  'docs/generate-a-tower.md',
  'examples/dev-squad/dev-squad.tower.yaml',
  'tools/squad/run.mjs',
  'index.html',
  'vite.config.ts',
];

describe('shipProblems (#11)', () => {
  it('accepts a pack of tracked files that holds every required path', () => {
    expect(shipProblems(REQUIRED, REQUIRED)).toEqual([]);
  });

  it('refuses a file git does not track, and accepts an untracked lib/ file', () => {
    const files = [...REQUIRED, 'notes/scratch.md', 'lib/cli/extra.js'];
    expect(shipProblems(files, REQUIRED)).toEqual(['notes/scratch.md: not tracked by git']);
  });

  it('refuses a test, a squad task and a secret file, and says why', () => {
    const files = [...REQUIRED, 'tests/a.test.ts', 'tools/squad/tasks/1.md', '.env.local'];
    expect(shipProblems(files, [...REQUIRED, 'tests/a.test.ts', 'tools/squad/tasks/1.md', '.env.local'])).toEqual([
      'tests/a.test.ts: must not ship',
      'tools/squad/tasks/1.md: must not ship',
      '.env.local: must not ship (environment file)',
    ]);
  });

  it('refuses a log outside examples/ and accepts one inside it', () => {
    const tracked = [...REQUIRED, 'debug.log', 'examples/x/run.log'];
    expect(shipProblems([...REQUIRED, 'debug.log', 'examples/x/run.log'], tracked)).toEqual([
      'debug.log: must not ship (log)',
    ]);
  });

  it('names each required path the pack lacks', () => {
    const files = REQUIRED.filter((p) => p !== 'index.html');
    expect(shipProblems(files, files)).toEqual(['index.html: missing from the package']);
  });
});
