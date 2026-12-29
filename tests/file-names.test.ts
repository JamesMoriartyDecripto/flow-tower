import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const moduleFile = /^(src|bin|tools|tests)\/.*\.(ts|tsx|js|mjs)$/;
const moduleExtension = /\.(ts|tsx|js|mjs)$/;

function clashes(paths: string[], keyOf: (path: string) => string): string[] {
  const groups = new Map<string, string[]>();
  for (const path of paths) {
    const key = keyOf(path).toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), path]);
  }
  return [...groups.values()].filter((group) => group.length > 1).map((group) => group.join(' <-> '));
}

function moduleClashes(paths: string[]): string[] {
  return clashes(
    paths.filter((p) => moduleFile.test(p)),
    (p) => p.replace(moduleExtension, ''),
  );
}

describe('file names that differ only in case (#573)', () => {
  it('no two tracked files and no two modules of src, bin, tools or tests differ only in case', () => {
    const listed = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' });
    const files = listed.split('\n').filter((f) => f !== '' && existsSync(join(root, f)));
    expect(clashes(files, (p) => p)).toEqual([]);
    expect(moduleClashes(files)).toEqual([]);
  });

  it('the matcher finds a component and a module that differ only in case, and ignores a stylesheet or a declaration file', () => {
    expect(moduleClashes(['src/a/Tiles.tsx', 'src/a/tiles.ts'])).toEqual(['src/a/Tiles.tsx <-> src/a/tiles.ts']);
    expect(moduleClashes(['src/a/share.css', 'src/a/Share.tsx'])).toEqual([]);
    expect(moduleClashes(['src/x.d.ts', 'src/x.js'])).toEqual([]);
  });
});
