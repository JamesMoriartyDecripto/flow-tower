import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeGh } from '../tools/squad/runner-gh.mjs';

type Call = { cmd: string; args: string[]; opts: { input?: string } };
type Result = { status: number; stdout: string; stderr: string };

// A fake exec: records every call and answers from a script, in order. Unscripted calls succeed with empty output.
function fakeExec(script: Result[] = []) {
  const calls: Call[] = [];
  const exec = (cmd: string, args: string[], opts: { input?: string } = {}) => {
    calls.push({ cmd, args, opts });
    return script.shift() ?? { status: 0, stdout: '', stderr: '' };
  };
  return { exec, calls };
}

const ok = (stdout = ''): Result => ({ status: 0, stdout, stderr: '' });
const REPO = 'owner/name';

describe('makeGh', () => {
  it('queue sorts issues by createdAt, oldest first', () => {
    const list = [
      { number: 3, created_at: '2026-03-01T00:00:00Z' },
      { number: 1, created_at: '2026-01-01T00:00:00Z' },
      { number: 2, created_at: '2026-02-01T00:00:00Z' },
    ];
    const { exec, calls } = fakeExec([ok(JSON.stringify(list))]);
    const got = makeGh(exec, REPO).queue();
    expect(got.map((i: { number: number }) => i.number)).toEqual([1, 2, 3]);
    expect(calls[0].args[1]).toBe(`repos/${REPO}/issues?labels=squad%3Ago&state=open&sort=created&direction=asc&per_page=50`);
  });

  it('queue leaves out pull requests, which the REST issue list also returns', () => {
    const list = [
      { number: 1, created_at: '2026-01-01T00:00:00Z', title: 'issue', body: null, labels: [] },
      { number: 2, created_at: '2026-01-02T00:00:00Z', title: 'a pr', pull_request: {}, labels: [] },
    ];
    const { exec } = fakeExec([ok(JSON.stringify(list))]);
    expect(makeGh(exec, REPO).queue()).toEqual([{ number: 1, title: 'issue', body: '', labels: [], createdAt: '2026-01-01T00:00:00Z' }]);
  });

  it('claim returns true when the re-read shows squad:running and not squad:go', () => {
    const { exec } = fakeExec([ok(), ok(), ok(), ok(JSON.stringify({ labels: [{ name: 'squad:running' }] }))]);
    expect(makeGh(exec, REPO).claim(7)).toBe(true);
  });

  it('claim returns false when the re-read still shows squad:go', () => {
    const { exec } = fakeExec([ok(), ok(), ok(), ok(JSON.stringify({ labels: [{ name: 'squad:go' }, { name: 'squad:running' }] }))]);
    expect(makeGh(exec, REPO).claim(7)).toBe(false);
  });

  it('claim also removes a stale squad:failed label', () => {
    const { exec, calls } = fakeExec([ok(), ok(), ok(), ok(JSON.stringify({ labels: [{ name: 'squad:running' }] }))]);
    makeGh(exec, REPO).claim(7);
    expect(calls[0].args).toEqual(['api', `repos/${REPO}/issues/7/labels`, '-X', 'POST', '--input', '-']);
    expect(JSON.parse(calls[0].opts.input ?? '')).toEqual({ labels: ['squad:running'] });
    expect(calls[1].args).toEqual(['api', `repos/${REPO}/issues/7/labels/squad%3Ago`, '-X', 'DELETE']);
    expect(calls[2].args).toEqual(['api', `repos/${REPO}/issues/7/labels/squad%3Afailed`, '-X', 'DELETE']);
    expect(calls[3].args).toEqual(['api', `repos/${REPO}/issues/7`, '-X', 'GET']);
  });

  it('release removes only squad:running, so the issue never reads as ready for review', () => {
    const { exec, calls } = fakeExec();
    makeGh(exec, REPO).release(4);
    expect(calls[0].args).toEqual(['api', `repos/${REPO}/issues/4/labels/squad%3Arunning`, '-X', 'DELETE']);
    expect(calls[0].args.join(' ')).not.toContain('squad:review');
  });

  it('comment passes the body via input, never in the arguments', () => {
    const body = 'plan: --title evil\nline two';
    const { exec, calls } = fakeExec();
    makeGh(exec, REPO).comment(5, body);
    expect(JSON.parse(calls[0].opts.input ?? '')).toEqual({ body });
    expect(calls[0].args).toEqual(['api', `repos/${REPO}/issues/5/comments`, '-X', 'POST', '--input', '-']);
    expect(calls[0].args.join(' ')).not.toContain('evil');
  });

  it('fail makes three calls in order: the comment, the failed label, then the running label removed', () => {
    const { exec, calls } = fakeExec();
    makeGh(exec, REPO).fail(9, 'tests are red');
    expect(calls).toHaveLength(3);
    expect(calls[0].args[1]).toBe(`repos/${REPO}/issues/9/comments`);
    expect(JSON.parse(calls[0].opts.input ?? '')).toEqual({ body: 'Dev Squad stopped: tests are red' });
    expect(calls[1].args[1]).toBe(`repos/${REPO}/issues/9/labels`);
    expect(JSON.parse(calls[1].opts.input ?? '')).toEqual({ labels: ['squad:failed'] });
    expect(calls[2].args).toEqual(['api', `repos/${REPO}/issues/9/labels/squad%3Arunning`, '-X', 'DELETE']);
  });

  it('removing a label that is not on the issue passes', () => {
    const gone = { status: 1, stdout: '', stderr: 'gh: Label does not exist (HTTP 404)' };
    const { exec, calls } = fakeExec([gone, ok()]);
    expect(() => makeGh(exec, REPO).done(3)).not.toThrow();
    expect(calls).toHaveLength(2);
  });

  it('a 404 with another message throws with the method, the path and the first stderr line', () => {
    const { exec } = fakeExec([{ status: 1, stdout: '', stderr: 'gh: Not Found (HTTP 404)\nmore detail' }]);
    expect(() => makeGh(exec, REPO).release(3)).toThrow(`gh DELETE repos/${REPO}/issues/3/labels/squad%3Arunning failed: gh: Not Found (HTTP 404)`);
  });

  it('a nonzero status throws with the method, the path without the query and the first stderr line', () => {
    const { exec } = fakeExec([{ status: 1, stdout: '', stderr: 'HTTP 500: boom\nmore detail' }]);
    expect(() => makeGh(exec, REPO).queue()).toThrow(`gh GET repos/${REPO}/issues failed: HTTP 500: boom`);
  });

  it('draftPr sends draft true and the text of the body file, and returns its html_url', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gh-draft-'));
    const bodyFile = join(dir, 'pr.md');
    writeFileSync(bodyFile, 'Closes #1\n\nsummary');
    const { exec, calls } = fakeExec([ok(JSON.stringify({ html_url: 'https://github.com/owner/name/pull/1' }))]);
    const url = makeGh(exec, REPO).draftPr({ branch: 'squad/1', base: 'main', title: 'fix: x', bodyFile });
    expect(url).toBe('https://github.com/owner/name/pull/1');
    expect(calls[0].args).toEqual(['api', `repos/${REPO}/pulls`, '-X', 'POST', '--input', '-']);
    expect(JSON.parse(calls[0].opts.input ?? '')).toEqual({ title: 'fix: x', head: 'squad/1', base: 'main', body: 'Closes #1\n\nsummary', draft: true });
  });

  it('every call goes to a path under the repo', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gh-all-'));
    const bodyFile = join(dir, 'b.md');
    writeFileSync(bodyFile, 'text');
    const { exec, calls } = fakeExec([
      ok(JSON.stringify([])),
      ok(), ok(), ok(), ok(JSON.stringify({ labels: [{ name: 'squad:running' }] })),
      ok(), ok(), ok(), ok(),
      ok(JSON.stringify({ html_url: 'https://github.com/owner/name/pull/1' })),
      ok(), ok(),
    ]);
    const gh = makeGh(exec, REPO);
    gh.queue();
    gh.claim(1);
    gh.comment(1, 'hi');
    gh.fail(1, 'why');
    gh.draftPr({ branch: 'squad/1', base: 'main', title: 't', bodyFile });
    gh.done(1);
    expect(calls).toHaveLength(12);
    for (const c of calls) {
      expect(c.cmd).toBe('gh');
      expect(c.args[0]).toBe('api');
      expect(c.args[1]).toMatch(new RegExp(`^repos/${REPO}/`));
    }
  });
});
