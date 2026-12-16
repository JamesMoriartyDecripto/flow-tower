import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const markers = ['@ts-' + 'ignore', '@ts-' + 'expect-error', '@ts-' + 'nocheck', 'eslint-' + 'disable'];
const suppression = new RegExp(`(//|/\\*)\\s*(${markers.join('|')})`);

function suppressionsIn(name: string, text: string): string[] {
  return text
    .split('\n')
    .flatMap((line, i) => (suppression.test(line) ? [`${name}:${i + 1}`] : []));
}

describe('lint and type suppressions (#507)', () => {
  it('no tracked source file silences the typecheck or a linter', () => {
    const listed = execFileSync('git', ['ls-files', '--', 'src', 'bin', 'tools', 'tests', 'e2e'], {
      cwd: root,
      encoding: 'utf8',
    });
    const files = listed.split('\n').filter((f) => /\.(ts|tsx|mjs|js)$/.test(f) && existsSync(join(root, f)));
    const hits = files.flatMap((f) => suppressionsIn(f, readFileSync(join(root, f), 'utf8')));
    expect(hits).toEqual([]);
  });

  it('the matcher finds each marker in a comment and ignores one inside a string', () => {
    const commented = markers.map((m, i) => `line ${i + 1} // ${m}`);
    const inString = `const rule = 'no ${markers[0]}';`;
    const sample = [...commented, inString].join('\n');
    expect(suppressionsIn('sample.ts', sample)).toEqual([
      'sample.ts:1',
      'sample.ts:2',
      'sample.ts:3',
      'sample.ts:4',
    ]);
  });
});
