import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeDeps } from '../tools/squad/runner-deps.mjs';

type Call = { cmd: string; args: string[] };
const VERDICT = (v: string) => JSON.stringify({ verdict: v, findings: [] });
const FAKE_GH = { claim() {}, comment() {}, fail() {}, done() {}, draftPr() {} };
const tmp = () => mkdtempSync(join(tmpdir(), 'squad-resume-'));

// Pack succeeds, the security pass approves, and the reviewer answers the given texts in order.
function reviewerSetup(reviewerAnswers: string[]) {
  const home = tmp();
  const repo = tmp();
  mkdirSync(join(repo, 'tools', 'squad'), { recursive: true });
  writeFileSync(join(repo, 'tools', 'squad', 'squad.json'), JSON.stringify({ models: { reviewer: 'rev/model' } }));
  const staged: Call[] = [];
  const exec = (_cmd: string, args: string[]) => {
    if (args[0].endsWith('pack.mjs')) return { status: 0, stdout: 'packed', stderr: '' };
    return { status: 0, stdout: '', stderr: '' };
  };
  const stage = async (cmd: string, args: string[]) => {
    staged.push({ cmd, args });
    if (args[args.indexOf('--role') + 1] !== 'reviewer') return { status: 0, stdout: VERDICT('approve'), stderr: '' };
    const answer = reviewerAnswers[staged.filter((c) => c.args.includes('reviewer')).length - 1];
    return { status: 0, stdout: answer, stderr: '' };
  };
  const deps = makeDeps({ repo, home, exec, runner: '/runner', gh: FAKE_GH, stage });
  return { home, deps, staged };
}

describe('reviewer second pass', () => {
  it('runs the reviewer again on the main checkout model when its first answer has no verdict, and keeps the second answer', async () => {
    const { home, deps, staged } = reviewerSetup(['no json here', VERDICT('approve')]);
    const q = await deps.quality('/wt/7', { number: 7 });
    const reviewerRuns = staged.filter((c) => c.args.includes('reviewer'));
    expect(q.ok).toBe(true);
    expect(reviewerRuns).toHaveLength(2);
    expect(reviewerRuns[1].args[reviewerRuns[1].args.indexOf('--model') + 1]).toBe('rev/model');
    expect(readFileSync(join(home, 'squad-runner', 'out', '7-review.out'), 'utf8')).toBe(VERDICT('approve'));
  });

  it('fails with the reviewer named after two answers with no verdict, and runs the reviewer exactly twice', async () => {
    const { deps, staged } = reviewerSetup(['no json here', 'still none']);
    const q = await deps.quality('/wt/7', { number: 7 });
    expect(q.ok).toBe(false);
    expect(q.error).toBe('no verdict from reviewer');
    expect(staged.filter((c) => c.args.includes('reviewer'))).toHaveLength(2);
  });
});

describe('run record', () => {
  const idle = () => ({ status: 0, stdout: '', stderr: '' });
  const deps = () => {
    const home = tmp();
    return { home, ...makeDeps({ repo: tmp(), home, exec: idle, runner: '/runner', gh: FAKE_GH }) };
  };

  it('gives back the record that was saved, and null when none was saved', () => {
    const d = deps();
    expect(d.savedRun(7)).toBeNull();
    d.saveRun(7, { step: 2, cost: 0.5 });
    expect(d.savedRun(7)).toEqual({ step: 2, cost: 0.5 });
  });

  it('gives back null for a record file that is not a JSON object', () => {
    const d = deps();
    d.saveRun(7, { step: 1 });
    const file = join(d.home, 'squad-runner', 'state', '7.json');
    writeFileSync(file, '{broken');
    expect(d.savedRun(7)).toBeNull();
    writeFileSync(file, '[1, 2]');
    expect(d.savedRun(7)).toBeNull();
  });

  it('clears the record without throwing, also when it is already gone', () => {
    const d = deps();
    d.saveRun(7, { step: 1 });
    d.clearRun(7);
    expect(() => d.clearRun(7)).not.toThrow();
    expect(d.savedRun(7)).toBeNull();
  });
});

describe('resumable worktree', () => {
  const realExec = (cmd: string, args: string[], opts?: any) => {
    // The fetch has no remote to reach here; origin/main is set up by the test itself.
    if (args.includes('fetch')) return { status: 0, stdout: '', stderr: '' };
    try {
      const stdout = execFileSync(cmd, args, { encoding: 'utf8', env: opts?.env, timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'] });
      return { status: 0, stdout, stderr: '' };
    } catch (e: any) {
      return { status: e.status ?? 1, stdout: String(e.stdout ?? ''), stderr: String(e.stderr ?? '') };
    }
  };
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim();

  // A repo with origin/main at its first commit, and the issue's worktree sitting on the squad branch.
  function kept(commitAhead: boolean) {
    const repo = join(tmp(), 'flow-tower');
    mkdirSync(repo, { recursive: true });
    git(repo, 'init', '-q');
    writeFileSync(join(repo, 'a.txt'), 'a');
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'base');
    git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    const path = join(dirname(repo), 'flow-tower-squad', '7');
    git(repo, 'worktree', 'add', '-q', '-B', 'squad/7-fix-the-thing', path, 'origin/main');
    if (commitAhead) {
      writeFileSync(join(path, 'b.txt'), 'b');
      git(path, 'add', '.');
      git(path, 'commit', '-q', '-m', 'coder work');
    }
    const head = git(path, 'rev-parse', 'HEAD');
    writeFileSync(join(path, 'a.txt'), 'edited');
    const deps = makeDeps({ repo, home: tmp(), exec: realExec, runner: '/runner', gh: FAKE_GH });
    return { path, head, deps };
  }

  it('keeps a folder with a commit ahead and drops its uncommitted edit', { timeout: 60_000 }, async () => {
    const { path, head, deps } = kept(true);
    const wt = await deps.worktree({ number: 7, title: 'Fix the thing!' }, true);
    expect(wt.resumed).toBe(true);
    expect(git(path, 'rev-parse', 'HEAD')).toBe(head);
    expect(readFileSync(join(path, 'a.txt'), 'utf8')).toBe('a');
  });

  it('starts over when the branch has no commit ahead of origin/main', { timeout: 60_000 }, async () => {
    const { path, deps } = kept(false);
    const wt = await deps.worktree({ number: 7, title: 'Fix the thing!' }, true);
    expect(wt.resumed).toBe(false);
    expect(git(path, 'rev-list', '--count', 'origin/main..HEAD')).toBe('0');
    expect(readFileSync(join(path, 'a.txt'), 'utf8')).toBe('a');
  });

  it('starts over when resume is not asked for, even with a commit ahead', { timeout: 60_000 }, async () => {
    const { path, head, deps } = kept(true);
    const wt = await deps.worktree({ number: 7, title: 'Fix the thing!' });
    expect(wt.resumed).toBe(false);
    expect(git(path, 'rev-parse', 'HEAD')).not.toBe(head);
  });
});

describe('step commit title', () => {
  async function titleFor(issue: { title: string; labels?: { name: string }[] }) {
    const staged: Call[] = [];
    const stage = async (cmd: string, args: string[]) => {
      staged.push({ cmd, args });
      return { status: 0, stdout: '', stderr: '' };
    };
    const deps = makeDeps({ repo: tmp(), home: tmp(), exec: () => ({ status: 0, stdout: '', stderr: '' }), runner: '/runner', gh: FAKE_GH, stage });
    await deps.steps('/wt/7', '/tasks/7', { number: 7, ...issue });
    const args = staged.find((c) => c.cmd === 'bash')!.args;
    return args[args.length - 1];
  }

  it('keeps a title that already has a Conventional Commits type', async () => {
    expect(await titleFor({ title: 'feat(cli): add x' })).toBe('feat(cli): add x');
  });

  it('adds feat in front of a title with no type', async () => {
    expect(await titleFor({ title: 'Add x' })).toBe('feat: Add x');
  });

  it('adds fix in front of a title with no type when the issue has the bug label', async () => {
    expect(await titleFor({ title: 'Add x', labels: [{ name: 'bug' }] })).toBe('fix: Add x');
  });

  it('passes the title on one line, with the line break turned into a space', async () => {
    const title = await titleFor({ title: 'Add x\ny' });
    expect(title).toBe('feat: Add x y');
    expect(title).not.toMatch(/[\r\n]/);
  });
});
