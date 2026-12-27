import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const WORKTREE_GITDIR = /^(.*)[\\/]\.git[\\/]worktrees[\\/][^\\/]+$/;

/**
 * The name of the repository a folder belongs to: the folder's name, or for a git worktree (a `.git` file that
 * points into `<main>/.git/worktrees/<name>`) the name of the main checkout.
 */
export function repoName(dir: string): string {
  const abs = resolve(dir);
  const git = join(abs, '.git');
  if (!existsSync(git) || !statSync(git).isFile()) return basename(abs);
  const gitdir = /^gitdir: (.*)$/m.exec(readFileSync(git, 'utf8'))?.[1]?.trim();
  const main = gitdir ? WORKTREE_GITDIR.exec(resolve(abs, gitdir))?.[1] : undefined;
  return basename(main ?? abs);
}
