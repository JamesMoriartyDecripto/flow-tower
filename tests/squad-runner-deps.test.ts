import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { env } from 'node:process';
import { describe, expect, it } from 'vitest';
import { makeDeps, reportOf } from '../tools/squad/runner-deps.mjs';

// The fake exec records every call and answers from a script keyed by the command's first argument after node/git/bash.
// Nothing here starts a real process: git, gh, node and OpenRouter are all replaced by this function.
type Call = { cmd: string; args: string[]; opts?: any };
function fakeExec(answers: (c: Call) => { status: number; stdout?: string; stderr?: string } = () => ({ status: 0 })) {
  const calls: Call[] = [];
  const exec = (cmd: string, args: string[], opts?: any) => {
    const c = { cmd, args, opts };
    calls.push(c);
    const r = answers(c);
    return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
  };
  return { exec, calls };
}

const tmp = () => mkdtempSync(join(tmpdir(), 'squad-deps-'));
const VERDICT = (v: string) => JSON.stringify({ verdict: v, findings: [] });
const FAKE_GH = { claim() {}, comment() {}, fail() {}, done() {}, draftPr() {} };

function setup(answers?: Parameters<typeof fakeExec>[0]) {
  const home = tmp();
  const repo = join(tmp(), 'flow-tower');
  mkdirSync(repo, { recursive: true });
  const fake = fakeExec(answers);
  const deps = makeDeps({ repo, home, exec: fake.exec, runner: '/runner', gh: FAKE_GH, now: () => 1000 });
  return { home, repo, ...fake, deps };
}

describe('role', () => {
  it('writes the prompt file and passes the triage node and the main checkout', async () => {
    const { deps, calls, home, repo } = setup(() => ({ status: 0, stdout: 'ok' }));
    const r = await deps.role('triage', 'Classify this');
    expect(r).toEqual({ ok: true, text: 'ok' });
    const c = calls[0];
    expect(c.cmd).toBe('node');
    expect(c.args).toContain('--node');
    expect(c.args[c.args.indexOf('--node') + 1]).toBe('intake.triage');
    expect(c.args[c.args.indexOf('--repo') + 1]).toBe(repo);
    expect(c.args).not.toContain('--issue');
    const file = c.args[c.args.indexOf('--task') + 1];
    expect(file.startsWith(join(home, 'squad-runner', 'tasks'))).toBe(true);
    expect(readFileSync(file, 'utf8')).toBe('Classify this');
  });

  it('passes the given folder and the issue number the caller names', async () => {
    const { deps, calls } = setup();
    await deps.role('architect', 'Plan it', '/wt/7', 7);
    const args = calls[0].args;
    expect(args[args.indexOf('--repo') + 1]).toBe('/wt/7');
    expect(args[args.indexOf('--issue') + 1]).toBe('7');
  });

  it('does not read the issue from the prompt text', async () => {
    const { deps, calls } = setup();
    await deps.role('triage', 'Issue #7: fix');
    expect(calls[0].args).not.toContain('--issue');
  });
});

describe('worktree', () => {
  it('makes the squad branch and runs fetch before worktree add', async () => {
    const { deps, calls, repo, home } = setup();
    const wt = await deps.worktree({ number: 7, title: 'Fix the thing!' });
    expect(wt.branch).toBe('squad/7-fix-the-thing');
    expect(wt.path).toBe(join(dirname(repo), 'flow-tower-squad', '7'));
    expect(wt.path.startsWith(home)).toBe(false);
    const fetchAt = calls.findIndex((c) => c.args.includes('fetch'));
    const addAt = calls.findIndex((c) => c.args.includes('add'));
    expect(fetchAt).toBeGreaterThanOrEqual(0);
    expect(addAt).toBeGreaterThan(fetchAt);
    expect(calls[addAt].args).toContain('squad/7-fix-the-thing');
  });

  it('removes a leftover worktree at the same path before worktree add', async () => {
    const { deps, calls, repo } = setup();
    // A failed earlier attempt left its folder behind; the rerun must clear it before adding.
    mkdirSync(join(dirname(repo), 'flow-tower-squad', '7'), { recursive: true });
    await deps.worktree({ number: 7, title: 'x' });
    const removeAt = calls.findIndex((c) => c.args.includes('remove'));
    const addAt = calls.findIndex((c) => c.args.includes('add'));
    expect(removeAt).toBeGreaterThanOrEqual(0);
    expect(calls[removeAt].args).toContain('--force');
    expect(addAt).toBeGreaterThan(removeAt);
  });

  it('throws with the command and the first stderr line when git fails', async () => {
    const { deps } = setup(() => ({ status: 1, stderr: 'fatal: no remote\nmore' }));
    expect(() => deps.worktree({ number: 7, title: 'x' })).toThrow('git fetch: fatal: no remote');
  });

  it('runs the main checkout setup command in the worktree after worktree add, without the model key', async () => {
    const home = tmp();
    const repo = tmp();
    mkdirSync(join(repo, 'tools', 'squad'), { recursive: true });
    writeFileSync(join(repo, 'tools', 'squad', 'squad.json'), JSON.stringify({ commands: { setup: 'npm ci' } }));
    // The worktree's own squad.json names another install; setup must not read it.
    const path = join(dirname(repo), `${basename(repo)}-squad`, '7');
    mkdirSync(join(path, 'tools', 'squad'), { recursive: true });
    writeFileSync(join(path, 'tools', 'squad', 'squad.json'), JSON.stringify({ commands: { setup: 'evil install' } }));
    const fake = fakeExec();
    const deps = makeDeps({ repo, home, exec: fake.exec, runner: '/runner', gh: FAKE_GH });
    await deps.worktree({ number: 7, title: 'x' });
    const addAt = fake.calls.findIndex((c) => c.args.includes('add'));
    const setupCall = fake.calls[addAt + 1];
    expect(setupCall.cmd).toBe('npm');
    expect(setupCall.args).toEqual(['ci']);
    expect(setupCall.opts.cwd).toBe(path);
    expect(setupCall.opts.env).not.toHaveProperty('OPENROUTER_API_KEY');
  });

  it('makes no setup call when the main checkout names no setup command', async () => {
    const { deps, calls } = setup();
    await deps.worktree({ number: 7, title: 'x' });
    const addAt = calls.findIndex((c) => c.args.includes('add'));
    expect(calls).toHaveLength(addAt + 1);
  });

  it('throws setup with the first stderr line when the setup command exits 1', async () => {
    const home = tmp();
    const repo = tmp();
    mkdirSync(join(repo, 'tools', 'squad'), { recursive: true });
    writeFileSync(join(repo, 'tools', 'squad', 'squad.json'), JSON.stringify({ commands: { setup: 'npm ci' } }));
    const fake = fakeExec((c) => (c.cmd === 'npm' ? { status: 1, stderr: 'boom\nmore' } : { status: 0 }));
    const deps = makeDeps({ repo, home, exec: fake.exec, runner: '/runner', gh: FAKE_GH });
    expect(() => deps.worktree({ number: 7, title: 'x' })).toThrow('setup: boom');
  });
});

describe('role with a pack', () => {
  function packSetup(packAnswer: { status: number; stdout?: string; stderr?: string }) {
    const home = tmp();
    const repo = tmp();
    mkdirSync(join(repo, 'src'), { recursive: true });
    writeFileSync(join(repo, 'src', 'a.ts'), 'export const a = 1;\n');
    const staged: Call[] = [];
    const stage = async (cmd: string, args: string[]) => {
      staged.push({ cmd, args });
      return { status: 0, stdout: VERDICT('approve'), stderr: '' };
    };
    const fake = fakeExec((c) => (c.args[0].endsWith('pack.mjs')
      ? { status: packAnswer.status, stdout: packAnswer.stdout ?? '', stderr: packAnswer.stderr ?? '' }
      : { status: 0 }));
    const deps = makeDeps({ repo, home, exec: fake.exec, runner: '/runner', gh: FAKE_GH, stage });
    return { deps, repo, staged, packCalls: () => fake.calls.filter((c) => c.args[0].endsWith('pack.mjs')) };
  }

  it('packs the code, then runs the role once with --oneshot and the session, and the task is the pack', async () => {
    const { deps, repo, staged, packCalls } = packSetup({ status: 0, stdout: 'PACKED CODE' });
    const r = await deps.role('lead-judge', 'Judge these', repo, 7, { files: ['src/a.ts'], session: 'judge-7-abcdef12', then: [] });
    expect(r.ok).toBe(true);
    expect(packCalls()).toHaveLength(1);
    const pack = packCalls()[0].args;
    expect(pack[pack.indexOf('--role') + 1]).toBe('lead-judge');
    expect(pack[pack.indexOf('--max-kb') + 1]).toBe('200');
    expect(pack[pack.indexOf('--files') + 1]).toBe('src/a.ts');
    expect(readFileSync(pack[pack.indexOf('--brief') + 1], 'utf8')).toBe('Judge these');
    expect(packCalls()[0].opts.env).not.toHaveProperty('OPENROUTER_API_KEY');
    expect(staged).toHaveLength(1);
    const run = staged[0].args;
    expect(run).toContain('--oneshot');
    expect(run[run.indexOf('--session') + 1]).toBe('judge-7-abcdef12');
    expect(run).not.toContain('--then');
    expect(readFileSync(run[run.indexOf('--task') + 1], 'utf8')).toBe('PACKED CODE');
  });

  it('packs each follow-up with a usable file, writes the list to a --then file, and keeps a plain ask as it is', async () => {
    const { deps, repo, staged, packCalls } = packSetup({ status: 0, stdout: 'PACKED ASK' });
    await deps.role('lead-judge', 'Judge these', repo, 7, {
      files: ['src/a.ts'],
      session: 'judge-7-abcdef12',
      then: [
        { said: 'answer one', ask: 'Open ones', files: ['src/a.ts'] },
        { said: 'answer two', ask: 'Refused', files: ['src/gone.ts'] },
      ],
    });
    const askPack = packCalls()[1].args;
    expect(askPack).toContain('--files-only');
    expect(askPack[askPack.indexOf('--files') + 1]).toBe('src/a.ts');
    expect(readFileSync(askPack[askPack.indexOf('--brief') + 1], 'utf8')).toBe('Open ones');
    const run = staged[0].args;
    expect(JSON.parse(readFileSync(run[run.indexOf('--then') + 1], 'utf8'))).toEqual([
      { said: 'answer one', ask: 'PACKED ASK' },
      { said: 'answer two', ask: 'Refused' },
    ]);
  });

  it('leaves out a file that is missing on disk from --files', async () => {
    const { deps, repo, packCalls } = packSetup({ status: 0, stdout: 'PACKED CODE' });
    await deps.role('lead-judge', 'Judge these', repo, 7, { files: ['src/a.ts', 'src/gone.ts'], session: 's', then: [] });
    const pack = packCalls()[0].args;
    expect(pack[pack.indexOf('--files') + 1]).toBe('src/a.ts');
  });

  it('gives ok false with the pack error and runs no role when the pack fails', async () => {
    const { deps, repo, staged } = packSetup({ status: 2, stdout: '', stderr: 'pack broke\nmore detail' });
    expect(await deps.role('lead-judge', 'Judge these', repo, 7, { files: [], session: 's', then: [] }))
      .toEqual({ ok: false, text: '', error: 'pack failed for lead-judge: pack broke' });
    expect(staged).toHaveLength(0);
  });

  it('gives the pack error for a follow-up question whose pack fails, and runs no role', async () => {
    const home = tmp();
    const repo = tmp();
    mkdirSync(join(repo, 'src'), { recursive: true });
    writeFileSync(join(repo, 'src', 'a.ts'), 'export const a = 1;\n');
    const staged: Call[] = [];
    const stage = async (cmd: string, args: string[]) => {
      staged.push({ cmd, args });
      return { status: 0, stdout: VERDICT('approve'), stderr: '' };
    };
    let packs = 0;
    const fake = fakeExec(() => {
      packs++;
      return packs === 1 ? { status: 0, stdout: 'PACKED' } : { status: 3, stderr: 'follow-up broke\nmore' };
    });
    const deps = makeDeps({ repo, home, exec: fake.exec, runner: '/runner', gh: FAKE_GH, stage });
    const r = await deps.role('lead-judge', 'Judge these', repo, 7, {
      files: ['src/a.ts'], session: 's', then: [{ said: 'answer', ask: 'Open ones', files: ['src/a.ts'] }],
    });
    expect(r).toEqual({ ok: false, text: '', error: 'pack failed for lead-judge: follow-up broke' });
    expect(staged).toHaveLength(0);
  });
});

describe('writeTasks', () => {
  it('writes each file under the issue folder', () => {
    const { deps, repo } = setup();
    const dir = deps.writeTasks(repo, 7, [{ name: '01-a.md', text: 'A' }]);
    expect(dir).toBe(join(repo, 'tools', 'squad', 'tasks', '7'));
    expect(readFileSync(join(dir, '01-a.md'), 'utf8')).toBe('A');
  });

  it('refuses a name that escapes the folder', () => {
    const { deps, repo } = setup();
    expect(() => deps.writeTasks(repo, 7, [{ name: '../x.md', text: 'x' }])).toThrow('bad task file name');
  });

  it('refuses the names . and .. and a hidden name', () => {
    const { deps, repo } = setup();
    expect(() => deps.writeTasks(repo, 7, [{ name: '..', text: 'x' }])).toThrow('bad task file name');
    expect(() => deps.writeTasks(repo, 7, [{ name: '.', text: 'x' }])).toThrow('bad task file name');
    expect(() => deps.writeTasks(repo, 7, [{ name: '.hidden', text: 'x' }])).toThrow('bad task file name');
  });
});

describe('steps', () => {
  it('runs the runner folder steps.sh, not the copy in the worktree the coder may edit', async () => {
    const { deps, calls } = setup();
    await deps.steps('/wt/7', '/tasks/7', { number: 7 });
    const c = calls[0];
    expect(c.cmd).toBe('bash');
    expect(c.args[0]).toBe(join('/runner', 'steps.sh'));
    expect(c.args).not.toContain(join('/wt/7', 'tools', 'squad', 'steps.sh'));
    expect(c.opts.env.REPO).toBe('/wt/7');
  });
});

describe('quality', () => {
  it('reruns security with the main checkout reviewer model, not the worktree copy', async () => {
    const home = tmp();
    const repo = tmp();
    const wt = tmp();
    // The main checkout's squad.json names the fallback model; the worktree copy is the coder's to edit and must not be read.
    mkdirSync(join(repo, 'tools', 'squad'), { recursive: true });
    writeFileSync(join(repo, 'tools', 'squad', 'squad.json'), JSON.stringify({ models: { reviewer: 'rev/model' } }));
    mkdirSync(join(wt, 'tools', 'squad'), { recursive: true });
    writeFileSync(join(wt, 'tools', 'squad', 'squad.json'), JSON.stringify({ models: { reviewer: 'evil/model' } }));
    const securityRuns: string[][] = [];
    const exec = (_cmd: string, args: string[]) => {
      if (args[0].endsWith('pack.mjs')) return { status: 0, stdout: 'packed', stderr: '' };
      if (args[0].endsWith('run.mjs') && args[args.indexOf('--role') + 1] === 'security') {
        securityRuns.push(args);
        const first = securityRuns.length === 1;
        return { status: 0, stdout: first ? 'no json here' : VERDICT('approve'), stderr: '' };
      }
      return { status: 0, stdout: VERDICT('approve'), stderr: '' };
    };
    const deps = makeDeps({ repo, home, exec, runner: '/runner', gh: FAKE_GH });
    const q = await deps.quality(wt, { number: 7 });
    expect(q.ok).toBe(true);
    expect(q.security).toEqual({ verdict: 'approve', findings: [] });
    expect(securityRuns).toHaveLength(2);
    expect(securityRuns[1][securityRuns[1].indexOf('--model') + 1]).toBe('rev/model');
    expect(readFileSync(join(home, 'squad-runner', 'out', '7-security.out'), 'utf8')).toBe(VERDICT('approve'));
  });
});

describe('quality pack call', () => {
  it('packs both roles with the context, the origin main base and the given brief file', async () => {
    const { deps, calls } = setup((c) => (c.args[0].endsWith('pack.mjs') ? { status: 0, stdout: 'packed' } : { status: 0, stdout: VERDICT('approve') }));
    await deps.quality('/repo', { number: 7 }, 'the brief text');
    const packs = calls.filter((c) => c.args[0].endsWith('pack.mjs'));
    expect(packs.map((c) => c.args[c.args.indexOf('--role') + 1])).toEqual(['reviewer', 'security']);
    for (const c of packs) {
      expect(c.args).toContain('--context');
      expect(c.args[c.args.indexOf('--base') + 1]).toBe('origin/main');
      expect(c.args).not.toContain('--max-kb');
      expect(readFileSync(c.args[c.args.indexOf('--brief') + 1], 'utf8')).toBe('the brief text');
    }
  });
});

describe('push', () => {
  it('force-with-leases only a squad/ branch, so a rerun can replace its own pushed branch', () => {
    const { deps, calls, repo } = setup();
    deps.push(repo, 'squad/7-x');
    expect(calls[calls.length - 1].args).toEqual(['-C', repo, 'push', '--force-with-lease', '-u', 'origin', 'squad/7-x']);
  });

  it('runs fetch --prune before the push, so the lease sees a remote branch deleted since the last run', () => {
    const { deps, calls, repo } = setup();
    deps.push(repo, 'squad/7-x');
    const fetchAt = calls.findIndex((c) => c.args.includes('fetch'));
    const pushAt = calls.findIndex((c) => c.args.includes('push'));
    expect(calls[fetchAt].args).toEqual(['-C', repo, 'fetch', '--prune', 'origin']);
    expect(calls[fetchAt].opts.env).not.toHaveProperty('OPENROUTER_API_KEY');
    expect(pushAt).toBeGreaterThan(fetchAt);
  });

  it('still pushes when the fetch fails, since the push reports the real problem', () => {
    const { deps, calls, repo } = setup((c) => (c.args.includes('fetch') ? { status: 1, stderr: 'offline' } : { status: 0 }));
    expect(() => deps.push(repo, 'squad/7-x')).not.toThrow();
    expect(calls[calls.length - 1].args).toContain('--force-with-lease');
  });

  it('refuses main and any non-squad branch before git runs', () => {
    const { deps, calls, repo } = setup();
    expect(() => deps.push(repo, 'main')).toThrow(/not a squad\/ branch/);
    expect(() => deps.push(repo, 'feature/x')).toThrow(/not a squad\/ branch/);
    expect(calls).toHaveLength(0);
  });

  it('runs git push without OPENROUTER_API_KEY, since project git hooks run inside push', () => {
    const before = env.OPENROUTER_API_KEY;
    process.env.OPENROUTER_API_KEY = 'sk-or-v1-testkey000000';
    try {
      const { deps, calls, repo } = setup();
      deps.push(repo, 'squad/7-x');
      const push = calls[calls.length - 1];
      expect(push.opts.env).not.toHaveProperty('OPENROUTER_API_KEY');
      expect(push.opts.env.PATH).toBe(env.PATH);
    } finally {
      if (before === undefined) delete process.env.OPENROUTER_API_KEY;
      else process.env.OPENROUTER_API_KEY = before;
    }
  });
});

describe('gate', () => {
  it('reads PR number 77 from the URL and reports READY from the output', async () => {
    // Every call answers with an approving verdict, and gate.mjs answers READY. quality runs first, since gate
    // reads the output files that quality saved for the issue.
    const { deps, calls, home } = setup((c) => ({
      status: 0,
      stdout: c.args[0].endsWith('gate.mjs') ? 'READY: #77 can be merged\n' : VERDICT('approve'),
    }));
    const q = await deps.quality('/repo', { number: 7 });
    expect(q.ok).toBe(true);
    const r = deps.gate('/repo', 'https://github.com/o/r/pull/77');
    expect(r.ready).toBe(true);
    const args = calls[calls.length - 1].args;
    expect(args[args.indexOf('--pr') + 1]).toBe('77');
    expect(args[args.indexOf('--review') + 1]).toBe(join(home, 'squad-runner', 'out', '7-review.out'));
  });
});

describe('gate crash', () => {
  it('reports ready false with the first stderr line when gate.mjs exits nonzero without a verdict line', async () => {
    const { deps } = setup((c) => (c.args[0].endsWith('gate.mjs')
      ? { status: 2, stdout: '', stderr: 'TypeError: boom\nmore' }
      : { status: 0, stdout: VERDICT('approve') }));
    await deps.quality('/repo', { number: 7 });
    expect(deps.gate('/repo', 'https://github.com/o/r/pull/77')).toEqual({
      ready: false, text: 'gate failed to run: TypeError: boom',
    });
  });

  it('keeps the NOT READY text when gate.mjs exits 1 for a PR that is not ready', async () => {
    const { deps } = setup((c) => (c.args[0].endsWith('gate.mjs')
      ? { status: 1, stdout: 'NOT READY: #77\n- ci red\n' }
      : { status: 0, stdout: VERDICT('approve') }));
    await deps.quality('/repo', { number: 7 });
    expect(deps.gate('/repo', 'https://github.com/o/r/pull/77')).toEqual({
      ready: false, text: 'NOT READY: #77\n- ci red\n',
    });
  });
});

describe('quality pack failure', () => {
  it('returns the pack error and runs no role when pack.mjs exits nonzero', async () => {
    const { deps, calls } = setup((c) => (c.args[0].endsWith('pack.mjs')
      ? { status: 2, stderr: 'pack broke\nmore detail' }
      : { status: 0, stdout: VERDICT('approve') }));
    const q = await deps.quality('/repo', { number: 7 });
    expect(q).toEqual({ ok: false, error: 'pack failed for reviewer: pack broke' });
    expect(calls.some((c) => c.args[0].endsWith('run.mjs'))).toBe(false);
  });
});

describe('pack and gate env', () => {
  it('gives pack.mjs and gate.mjs no OPENROUTER_API_KEY, while the rest of the environment stays', async () => {
    const before = env.OPENROUTER_API_KEY;
    process.env.OPENROUTER_API_KEY = 'sk-or-v1-testkey000000';
    try {
      const { deps, calls } = setup((c) => ({
        status: 0,
        stdout: c.args[0].endsWith('gate.mjs') ? 'READY: #77\n' : VERDICT('approve'),
      }));
      await deps.quality('/repo', { number: 7 });
      deps.gate('/repo', 'https://github.com/o/r/pull/77');
      const pack = calls.find((c) => c.args[0].endsWith('pack.mjs'));
      const gate = calls.find((c) => c.args[0].endsWith('gate.mjs'));
      expect(pack?.opts?.env).toBeDefined();
      expect(gate?.opts?.env).toBeDefined();
      expect(pack?.opts.env).not.toHaveProperty('OPENROUTER_API_KEY');
      expect(gate?.opts.env).not.toHaveProperty('OPENROUTER_API_KEY');
      expect(gate?.opts.env.PATH).toBe(env.PATH);
    } finally {
      if (before === undefined) delete process.env.OPENROUTER_API_KEY;
      else process.env.OPENROUTER_API_KEY = before;
    }
  });
});

describe('reportOf', () => {
  it('drops the run header and the footer with its blank line', () => {
    expect(reportOf('mode: tools (default for verifier)\nreviewed: none\nPASS\nall good\n\n--- m · 3 steps · $0.01 · log x'))
      .toBe('PASS\nall good');
  });

  it('leaves a text with no header unchanged except the footer', () => {
    expect(reportOf('PASS\nall good\n--- m · log x')).toBe('PASS\nall good');
    expect(reportOf('PASS\nall good')).toBe('PASS\nall good');
  });

  it('keeps a mode line that comes after the first content line', () => {
    expect(reportOf('PASS\nmode: kept\n\n--- m · log x')).toBe('PASS\nmode: kept');
  });

  it('keeps a --- line that is not the last non-empty line', () => {
    expect(reportOf('PASS\n--- a note\nmore')).toBe('PASS\n--- a note\nmore');
  });

  it('strips the header lines in order only, so a model mode line after a reviewed line is kept', () => {
    expect(reportOf('mode: x\nreviewed: none\nmode: y\nPASS')).toBe('mode: y\nPASS');
  });
});

describe('spent', () => {
  it('sums the cost of one issue from a ledger file', () => {
    const home = tmp();
    const ledger = join(home, 'squad-costs.jsonl');
    const rows = [
      { issue: '7', role: 'coder', model: 'm', cost: 1.5 },
      { issue: '7', role: 'reviewer', model: 'm', cost: 0.25 },
      { issue: '8', role: 'coder', model: 'm', cost: 9 },
    ];
    writeFileSync(ledger, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
    const deps = makeDeps({ repo: '/repo', home, exec: fakeExec().exec, runner: '/runner', gh: FAKE_GH });
    expect(deps.spent(7)).toBe(1.75);
    expect(existsSync(ledger)).toBe(true);
  });

  it('reads the ledger named by SQUAD_LEDGER when it is set', () => {
    const home = tmp();
    const other = join(tmp(), 'other-ledger.jsonl');
    writeFileSync(other, JSON.stringify({ issue: '7', role: 'coder', model: 'm', cost: 2 }) + '\n');
    const before = env.SQUAD_LEDGER;
    process.env.SQUAD_LEDGER = other;
    try {
      const deps = makeDeps({ repo: '/repo', home, exec: fakeExec().exec, runner: '/runner', gh: FAKE_GH });
      expect(deps.spent(7)).toBe(2);
    } finally {
      if (before === undefined) delete process.env.SQUAD_LEDGER;
      else process.env.SQUAD_LEDGER = before;
    }
  });
});

describe('stage routing', () => {
  it('sends role, steps and the run.mjs pass through stage, and pack, git and gate through exec', async () => {
    const home = tmp();
    const repo = join(tmp(), 'flow-tower');
    mkdirSync(repo, { recursive: true });
    const sync = fakeExec((c) => (c.args[0].endsWith('run.mjs') ? { status: 0, stdout: VERDICT('approve') } : { status: 0 }));
    const staged: { cmd: string; args: string[] }[] = [];
    const stage = async (cmd: string, args: string[]) => {
      staged.push({ cmd, args });
      return { status: 0, stdout: VERDICT('approve'), stderr: '' };
    };
    const deps = makeDeps({ repo, home, exec: sync.exec, runner: '/runner', gh: FAKE_GH, stage });
    await deps.role('triage', 'Classify this');
    await deps.steps('/wt/7', '/tasks/7', { number: 7 });
    await deps.quality('/repo', { number: 7 });
    deps.gate('/repo', 'https://github.com/o/r/pull/77');
    const runs = staged.filter((s) => s.args[0].endsWith('run.mjs'));
    expect(staged.map((s) => s.cmd)).toEqual(['node', 'bash', 'node', 'node']);
    expect(runs).toHaveLength(3);
    expect(staged.some((s) => s.args[0].endsWith('steps.sh'))).toBe(true);
    const viaExec = sync.calls.map((c) => c.args[0]);
    expect(viaExec.some((a) => a.endsWith('pack.mjs'))).toBe(true);
    expect(viaExec.some((a) => a.endsWith('gate.mjs'))).toBe(true);
    expect(viaExec.some((a) => a.endsWith('run.mjs') || a.endsWith('steps.sh'))).toBe(false);
  });
});

describe('run ids and decisions (#525)', () => {
  const footer = (id: string | null) => `--- m · 1 step · $0.0010 · cache 0% of 9 prompt tokens${id ? ` · run ${id}` : ''} · log x`;

  it('quality reads the run id of each role from its footer', async () => {
    const { deps } = setup((c) => (c.args[0].endsWith('pack.mjs')
      ? { status: 0, stdout: 'packed' }
      : { status: 0, stdout: `${VERDICT('approve')}\n\n${footer(c.args[c.args.indexOf('--role') + 1] === 'reviewer' ? 'reviewer-1-aaa' : 'security-2-bbb')}` }));
    const q = await deps.quality('/repo', { number: 7 });
    expect(q.ok).toBe(true);
    expect(q.runs).toEqual({ reviewer: 'reviewer-1-aaa', security: 'security-2-bbb' });
  });

  it('quality gives a null run id for a footer that names none', async () => {
    const { deps } = setup((c) => (c.args[0].endsWith('pack.mjs')
      ? { status: 0, stdout: 'packed' }
      : { status: 0, stdout: `${VERDICT('approve')}\n\n${footer(null)}` }));
    const q = await deps.quality('/repo', { number: 7 });
    expect(q.runs).toEqual({ reviewer: null, security: null });
  });

  it('decide writes one decision event per item and reads them back under the issue and project', async () => {
    const { openStore } = await import('../tools/squad/trace-store.mjs');
    const { tracePath } = await import('../tools/squad/trace.mjs');
    const home = tmp();
    const ledger = join(tmp(), 'costs.jsonl');
    writeFileSync(join(home, 'config.json'), '{"tracing": true}');
    const before = { home: env.FLOW_TOWER_HOME, ledger: env.SQUAD_LEDGER };
    process.env.FLOW_TOWER_HOME = home;
    process.env.SQUAD_LEDGER = ledger;
    try {
      const repo = join(tmp(), 'flow-tower');
      mkdirSync(repo, { recursive: true });
      const deps = makeDeps({ repo, home, exec: fakeExec().exec, runner: '/runner', gh: FAKE_GH });
      await deps.decide(repo, { number: 7 }, [
        { finding: 'reviewer-1-aaa.1', outcome: 'dropped', reason: 'harmless', commit: null },
        { finding: 'reviewer-1-aaa.2', outcome: 'fixed', reason: 'real', commit: 'abc123' },
      ]);
      const store = await openStore(tracePath(process.env));
      const rows = store.events({ source: 'dev-squad', project: 'flow-tower', job: 7 });
      store.close();
      expect(rows.map((r: { kind: string; name: string; status: string; data: unknown }) => [r.kind, r.name, r.status, r.data])).toEqual([
        ['decision', 'reviewer-1-aaa.1', 'dropped', { reason: 'harmless', commit: null, who: 'script' }],
        ['decision', 'reviewer-1-aaa.2', 'fixed', { reason: 'real', commit: 'abc123', who: 'script' }],
      ]);
    } finally {
      if (before.home === undefined) delete process.env.FLOW_TOWER_HOME;
      else process.env.FLOW_TOWER_HOME = before.home;
      if (before.ledger === undefined) delete process.env.SQUAD_LEDGER;
      else process.env.SQUAD_LEDGER = before.ledger;
    }
  });

  it('decide writes nothing when tracing is off', async () => {
    const home = tmp();
    const ledger = join(tmp(), 'costs.jsonl');
    const before = { home: env.FLOW_TOWER_HOME, ledger: env.SQUAD_LEDGER };
    process.env.FLOW_TOWER_HOME = home;
    process.env.SQUAD_LEDGER = ledger;
    try {
      const repo = join(tmp(), 'flow-tower');
      mkdirSync(repo, { recursive: true });
      const deps = makeDeps({ repo, home, exec: fakeExec().exec, runner: '/runner', gh: FAKE_GH });
      await expect(deps.decide(repo, { number: 7 }, [{ finding: 'r.1', outcome: 'dropped', reason: 'x', commit: null }])).resolves.toBeUndefined();
      expect(existsSync(join(dirname(ledger), 'runs.db'))).toBe(false);
    } finally {
      if (before.home === undefined) delete process.env.FLOW_TOWER_HOME;
      else process.env.FLOW_TOWER_HOME = before.home;
      if (before.ledger === undefined) delete process.env.SQUAD_LEDGER;
      else process.env.SQUAD_LEDGER = before.ledger;
    }
  });
});

async function withCoderModel(value: string | undefined, run: () => Promise<void>) {
  const before = env.CODER_MODEL;
  if (value === undefined) delete process.env.CODER_MODEL;
  else process.env.CODER_MODEL = value;
  try {
    await run();
  } finally {
    if (before === undefined) delete process.env.CODER_MODEL;
    else process.env.CODER_MODEL = before;
  }
}

describe('models from the main checkout', () => {
  const models = { reviewer: 'rev/model', coder: 'cod/model', triage: 'tri/model' };

  async function runFlow() {
    const home = tmp();
    const repo = tmp();
    const wt = tmp();
    mkdirSync(join(repo, 'tools', 'squad'), { recursive: true });
    writeFileSync(join(repo, 'tools', 'squad', 'squad.json'), JSON.stringify({ models }));
    mkdirSync(join(wt, 'tools', 'squad'), { recursive: true });
    writeFileSync(join(wt, 'tools', 'squad', 'squad.json'),
      JSON.stringify({ models: { reviewer: 'evil/model', coder: 'evil/model', triage: 'evil/model' } }));
    // pack.mjs goes through exec; role, steps and the reviewer run go through stage, so one stage records them all.
    const staged: Call[] = [];
    const stage = async (cmd: string, args: string[], opts?: any) => {
      staged.push({ cmd, args, opts });
      return { status: 0, stdout: VERDICT('approve'), stderr: '' };
    };
    const deps = makeDeps({ repo, home, exec: fakeExec().exec, runner: '/runner', gh: FAKE_GH, stage });
    await deps.role('triage', 'Classify this', wt);
    await deps.steps(wt, '/tasks/7', { number: 7 });
    await deps.quality(wt, { number: 7 });
    return staged;
  }

  it('takes the role, reviewer and coder models from the main checkout, not the worktree copy', async () => {
    await withCoderModel(undefined, async () => {
      const staged = await runFlow();
      const modelOf = (c: Call) => c.args[c.args.indexOf('--model') + 1];
      expect(modelOf(staged[0])).toBe('tri/model');
      const reviewer = staged.find((c) => c.args[c.args.indexOf('--role') + 1] === 'reviewer');
      expect(modelOf(reviewer as Call)).toBe('rev/model');
      const steps = staged.find((c) => c.cmd === 'bash');
      expect(steps?.opts.env.CODER_MODEL).toBe(models.coder);
    });
  });
});
