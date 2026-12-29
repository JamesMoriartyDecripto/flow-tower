import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
