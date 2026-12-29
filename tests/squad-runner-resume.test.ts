import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeDeps } from '../tools/squad/runner-deps.mjs';
import { issueKey } from '../tools/squad/runner-recover.mjs';
import { workIssue } from '../tools/squad/runner-core.mjs';

type Call = { cmd: string; args: string[] };
const VERDICT = (v: string) => JSON.stringify({ verdict: v, findings: [] });
const FAKE_GH = { claim() {}, comment() {}, fail() {}, done() {}, draftPr() {} };
const tmp = () => mkdtempSync(join(tmpdir(), 'squad-resume-'));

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
    return { home, ...makeDeps({ repo: join(tmp(), 'flow-tower'), home, exec: idle, runner: '/runner', gh: FAKE_GH }) };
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
    const file = join(d.home, 'squad-runner', 'state', 'flow-tower-7.json');
    writeFileSync(file, '{broken');
    expect(d.savedRun(7)).toBeNull();
    writeFileSync(file, '[1, 2]');
    expect(d.savedRun(7)).toBeNull();
  });

  it('keeps the records of two projects apart when both use the same issue number', () => {
    const home = tmp();
    const alpha = makeDeps({ repo: join(tmp(), 'alpha'), home, exec: idle, runner: '/runner', gh: FAKE_GH });
    const beta = makeDeps({ repo: join(tmp(), 'beta'), home, exec: idle, runner: '/runner', gh: FAKE_GH });
    alpha.saveRun(7, { project: 'alpha' });
    beta.saveRun(7, { project: 'beta' });
    expect(alpha.savedRun(7)).toEqual({ project: 'alpha' });
    expect(beta.savedRun(7)).toEqual({ project: 'beta' });
    alpha.clearRun(7);
    expect(alpha.savedRun(7)).toBeNull();
    expect(beta.savedRun(7)).toEqual({ project: 'beta' });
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

  it('starts over when the kept commit has reached origin/main since the last fetch', { timeout: 60_000 }, async () => {
    const live = (cmd: string, args: string[], opts?: any) => {
      try {
        const stdout = execFileSync(cmd, args, { encoding: 'utf8', env: opts?.env, timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'] });
        return { status: 0, stdout, stderr: '' };
      } catch (e: any) {
        return { status: e.status ?? 1, stdout: String(e.stdout ?? ''), stderr: String(e.stderr ?? '') };
      }
    };
    const root = tmp();
    const origin = join(root, 'origin.git');
    execFileSync('git', ['init', '-q', '--bare', origin]);
    const seed = join(root, 'seed');
    mkdirSync(seed);
    git(seed, 'init', '-q');
    writeFileSync(join(seed, 'a.txt'), 'a');
    git(seed, 'add', '.');
    git(seed, 'commit', '-q', '-m', 'base');
    git(seed, 'push', '-q', origin, 'HEAD:refs/heads/main');
    const repo = join(root, 'flow-tower');
    execFileSync('git', ['clone', '-q', origin, repo]);
    const path = join(root, 'flow-tower-squad', '7');
    git(repo, 'worktree', 'add', '-q', '-B', 'squad/7-fix-the-thing', path, 'origin/main');
    writeFileSync(join(path, 'b.txt'), 'b');
    git(path, 'add', '.');
    git(path, 'commit', '-q', '-m', 'coder work');
    git(seed, 'pull', '-q', path, 'squad/7-fix-the-thing');
    git(seed, 'push', '-q', origin, 'HEAD:refs/heads/main');
    expect(git(path, 'rev-list', '--count', 'origin/main..HEAD')).toBe('1');
    const deps = makeDeps({ repo, home: tmp(), exec: live, runner: '/runner', gh: FAKE_GH });
    const wt = await deps.worktree({ number: 7, title: 'Fix the thing!' }, true);
    expect(wt.resumed).toBe(false);
  });
});

describe('resumed worktree drops ignored task files', () => {
  const realExec = (cmd: string, args: string[], opts?: any) => {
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

  it('removes the ignored task folder of the issue and keeps other ignored files', { timeout: 60_000 }, async () => {
    const repo = join(tmp(), 'flow-tower');
    mkdirSync(repo, { recursive: true });
    git(repo, 'init', '-q');
    writeFileSync(join(repo, '.gitignore'), 'tools/squad/tasks/\ndeps/\n');
    writeFileSync(join(repo, 'a.txt'), 'a');
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'base');
    git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    const path = join(dirname(repo), 'flow-tower-squad', '7');
    git(repo, 'worktree', 'add', '-q', '-B', 'squad/7-fix-the-thing', path, 'origin/main');
    writeFileSync(join(path, 'b.txt'), 'b');
    git(path, 'add', '.');
    git(path, 'commit', '-q', '-m', 'coder work');
    mkdirSync(join(path, 'tools', 'squad', 'tasks', '7'), { recursive: true });
    writeFileSync(join(path, 'tools', 'squad', 'tasks', '7', '91-review-fixes.md'), 'old fix');
    mkdirSync(join(path, 'deps'));
    writeFileSync(join(path, 'deps', 'x.txt'), 'dep');
    const deps = makeDeps({ repo, home: tmp(), exec: realExec, runner: '/runner', gh: FAKE_GH });
    const wt = await deps.worktree({ number: 7, title: 'Fix the thing!' }, true);
    expect(wt.resumed).toBe(true);
    expect(existsSync(join(path, 'tools', 'squad', 'tasks', '7', '91-review-fixes.md'))).toBe(false);
    expect(existsSync(join(path, 'deps', 'x.txt'))).toBe(true);
  });
});

describe('issue key', () => {
  const issue = { title: 'Add x', body: 'Body.', labels: [] as { name: string }[] };

  it('changes when the bug label is added to a title with no type', () => {
    expect(issueKey({ ...issue, labels: [{ name: 'bug' }] })).not.toBe(issueKey(issue));
  });

  it('stays the same when an unrelated label is added', () => {
    expect(issueKey({ ...issue, labels: [{ name: 'docs' }] })).toBe(issueKey(issue));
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

const RESUME_ISSUE = { number: 7, title: 'Add a badge', body: 'Show a badge on the card.' };
const RESUME_LIMITS = { usdPerIssue: 5, minutes: 30, fixRounds: 1 };
const BADGE_PLAN = { criteria: ['badge shows'], steps: [{ title: 'Add badge', items: ['render it'], files: ['src/badge.ts'] }] };
const SENSITIVE_PLAN = { criteria: ['login works'], steps: [{ title: 'Guard login', items: ['check it'], files: ['src/auth.ts'] }] };
const TRIAGE_OK = '```json\n' + JSON.stringify({ route: 'full', areas: ['ui'], questions: [], rationale: 'ok' }) + '\n```';
const CLEAN = { ok: true, review: { findings: [] }, security: { findings: [] } };
const NO_VERDICT = { ok: false, error: 'no verdict from reviewer' };
const SIGN_OFF_REASON = 'sensitive area in the plan: a person must lead this issue (plan sign-off)';
const TWO_FINDINGS = { ok: true, review: { findings: [
  { file: 'src/a.ts:3', what: 'wrong', why: 'x', fix: 'y' },
  { file: 'src/b.ts:4', what: 'odd', why: 'x', fix: 'y' },
] }, security: { findings: [] } };
const ONE_FINDING = { ok: true, review: { findings: [{ file: 'src/c.ts:5', what: 'bug', why: 'x', fix: 'y' }] }, security: { findings: [] } };
const GREEN_STEP = { ok: true, tail: '', commit: 'abc123', red: null };
const json = (v: unknown) => '```json\n' + JSON.stringify(v) + '\n```';

function resumable(answers: { plans?: unknown[]; quality?: unknown[]; judge?: string[]; verifier?: string[] }) {
  const store: { record: any } = { record: null };
  const queue = {
    plans: [...(answers.plans ?? [])],
    quality: [...(answers.quality ?? [])],
    judge: [...(answers.judge ?? [])],
    verifier: [...(answers.verifier ?? [])],
  };
  const calls: string[] = [];
  const written: { name: string; text: string }[][] = [];
  const briefs: string[] = [];
  const fails: string[] = [];
  const deps = {
    gh: {
      claim: async () => true,
      comment: async () => {},
      fail: async (_n: number, reason: string) => { fails.push(reason); },
      done: async () => {},
      release: async () => {},
      draftPr: async () => 'https://pr/7',
    },
    discard: async () => {},
    role: async (name: string) => {
      calls.push(name);
      if (name === 'triage') return { ok: true, text: TRIAGE_OK };
      if (name === 'architect') return { ok: true, text: json(queue.plans.shift()) };
      if (name === 'lead-judge') return { ok: true, text: queue.judge.shift() };
      if (name === 'verifier') return { ok: true, text: queue.verifier.shift() ?? 'PASS' };
      return { ok: true, text: 'PASS' };
    },
    worktree: async (_issue: unknown, resume = false) => ({ path: '/wt', branch: 'squad/7', resumed: resume }),
    writeTasks: async (_p: string, _n: number, files: { name: string; text: string }[]) => {
      written.push(files);
      return '/wt/tasks';
    },
    steps: async () => GREEN_STEP,
    leftovers: () => [],
    changed: () => [],
    quality: async (_p: string, _i: unknown, brief: string) => {
      briefs.push(brief);
      return queue.quality.shift();
    },
    push: async () => {},
    decide: async () => {},
    gate: async () => ({ ready: true, text: 'READY: #7' }),
    spent: async () => 0,
    now: () => 0,
    savedRun: (_n: number) => (store.record === null ? null : JSON.parse(JSON.stringify(store.record))),
    saveRun: (_n: number, record: unknown) => { store.record = JSON.parse(JSON.stringify(record)); },
    clearRun: () => { store.record = null; },
  };
  return { deps, calls, written, briefs, fails, store };
}

describe('resumed run', () => {
  it('resumes from the saved record: the architect runs once, the saved tasks are written again, and the pull request opens', async () => {
    const r = resumable({ plans: [BADGE_PLAN], quality: [NO_VERDICT, CLEAN] });
    expect(await workIssue(RESUME_ISSUE, r.deps, RESUME_LIMITS)).toBe('failed');
    expect(r.fails).toEqual(['no verdict from reviewer']);
    expect(await workIssue(RESUME_ISSUE, r.deps, RESUME_LIMITS)).toBe('pr');
    expect(r.calls.filter((c) => c === 'architect')).toHaveLength(1);
    expect(r.written.map((files) => files.map((f) => f.name))).toEqual([['01-add-badge.md'], ['01-add-badge.md'], ['PR_BODY.md']]);
    expect(r.deps.savedRun(7)).toBeNull();
  });

  it('plans again when the issue text changed since the saved run', async () => {
    const r = resumable({ plans: [BADGE_PLAN, BADGE_PLAN], quality: [NO_VERDICT, CLEAN] });
    await workIssue(RESUME_ISSUE, r.deps, RESUME_LIMITS);
    const changed = { ...RESUME_ISSUE, body: 'Show a bigger badge on the card.' };
    expect(await workIssue(changed, r.deps, RESUME_LIMITS)).toBe('pr');
    expect(r.calls.filter((c) => c === 'architect')).toHaveLength(2);
  });

  it('keeps the drop and its reason in the review brief, and the fix round already used still counts', async () => {
    const r = resumable({
      plans: [BADGE_PLAN],
      quality: [TWO_FINDINGS, NO_VERDICT, ONE_FINDING],
      judge: [
        json({ R1: { decision: 'drop', reason: 'not real' }, R2: { decision: 'keep', reason: 'real' } }),
        json({ R1: { decision: 'keep', reason: 'real' } }),
      ],
    });
    await workIssue(RESUME_ISSUE, r.deps, RESUME_LIMITS);
    expect(await workIssue(RESUME_ISSUE, r.deps, RESUME_LIMITS)).toBe('pr');
    expect(r.briefs[2]).toContain('not real');
    expect(r.written.slice(2).map((files) => files.map((f) => f.name))).toEqual([['01-add-badge.md'], ['PR_BODY.md']]);
  });

  it('stops at once on a second HOLD when the saved run already had its HOLD fix', async () => {
    const r = resumable({
      plans: [BADGE_PLAN],
      quality: [CLEAN, NO_VERDICT, CLEAN],
      verifier: ['HOLD\nno test for the badge', 'HOLD\nno test for the badge'],
    });
    expect(await workIssue(RESUME_ISSUE, r.deps, RESUME_LIMITS)).toBe('failed');
    expect(r.store.record.held).toBe(true);
    expect(await workIssue(RESUME_ISSUE, r.deps, RESUME_LIMITS)).toBe('failed');
    expect(r.fails[1]).toMatch(/^verifier held the change/);
    expect(r.written.slice(2).map((files) => files.map((f) => f.name))).toEqual([['01-add-badge.md']]);
  });

  it('still stops a resumed run whose saved plan names a sensitive file, when no person approved it', async () => {
    const r = resumable({ plans: [SENSITIVE_PLAN], quality: [NO_VERDICT] });
    process.env.SQUAD_APPROVE = '7';
    try {
      expect(await workIssue(RESUME_ISSUE, r.deps, RESUME_LIMITS)).toBe('failed');
    } finally {
      delete process.env.SQUAD_APPROVE;
    }
    expect(await workIssue(RESUME_ISSUE, r.deps, RESUME_LIMITS)).toBe('failed');
    expect(r.fails[1]).toBe(SIGN_OFF_REASON);
    expect(r.briefs).toHaveLength(1);
  });
});
