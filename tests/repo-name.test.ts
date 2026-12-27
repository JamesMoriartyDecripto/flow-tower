import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { repoName } from '../src/server/repo-name.ts';

const dirs: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'repo-name-'));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('repoName (#530)', () => {
  it('names a folder that has no git by the folder name', () => {
    const dir = join(tempDir(), 'sales-tower');
    mkdirSync(dir);
    expect(repoName(dir)).toBe('sales-tower');
  });

  it('names a checkout by the folder name', () => {
    const dir = join(tempDir(), 'flow-tower');
    mkdirSync(join(dir, '.git'), { recursive: true });
    expect(repoName(dir)).toBe('flow-tower');
  });

  it('names a worktree by the main checkout it points into', () => {
    const main = join(tempDir(), 'flow-tower');
    mkdirSync(join(main, '.git', 'worktrees', 'feature-x'), { recursive: true });
    const worktree = join(tempDir(), 'feature-x');
    mkdirSync(worktree);
    writeFileSync(join(worktree, '.git'), `gitdir: ${join(main, '.git', 'worktrees', 'feature-x')}\n`);
    expect(repoName(worktree)).toBe('flow-tower');
  });
});
