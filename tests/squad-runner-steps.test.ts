import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { env } from 'node:process';
import { describe, expect, it } from 'vitest';
import { makeDeps } from '../tools/squad/runner-deps.mjs';

// Nothing here starts a process: stage (steps.sh) and exec (git) are fakes that record their calls.
type Call = { cmd: string; args: string[]; opts?: any };
const FAKE_GH = { claim() {}, comment() {}, fail() {}, done() {}, draftPr() {} };
const tmp = () => mkdtempSync(join(tmpdir(), 'squad-steps-'));

function setup(stageAnswer: { status: number; stdout?: string; stderr?: string }) {
  const home = tmp();
  const repo = join(tmp(), 'flow-tower');
  mkdirSync(repo, { recursive: true });
  const stageCalls: Call[] = [];
  const execCalls: Call[] = [];
  const stage = async (cmd: string, args: string[], opts?: any) => {
    stageCalls.push({ cmd, args, opts });
    return { stdout: '', stderr: '', ...stageAnswer };
  };
  const exec = (cmd: string, args: string[], opts?: any) => {
    execCalls.push({ cmd, args, opts });
    return { status: 0, stdout: 'HEAD-SHA\n', stderr: '' };
  };
  const deps = makeDeps({ repo, home, exec, runner: '/runner', gh: FAKE_GH, stage });
  return { deps, stageCalls, execCalls };
}

// A squad worktree's check log: the coder's output is not in it, only the project check's text, one line per number.
function checkLog(issue: number, step: string, lines: number) {
  const folder = mkdtempSync(join(tmpdir(), `squad-${issue}-`));
  const file = join(folder, `check-${step}.log`);
  writeFileSync(file, Array.from({ length: lines }, (_, i) => `log line ${i + 1}`).join('\n'));
  return file;
}

describe('steps red', () => {
  it('names the red step, keeps its RED line, and adds the end of its real check log', async () => {
    const log = checkLog(7, '02-parse', 100);
    const { deps } = setup({ status: 1, stdout: `=== #7 step 02-parse\nRED after step 02-parse: see ${log}\n` });
    const r = await deps.steps('/wt/7', '/tasks/7', { number: 7 });
    expect(r.ok).toBe(false);
    expect(r.red?.step).toBe('02-parse');
    expect(r.red?.failure.startsWith(`RED after step 02-parse: see ${log}\n`)).toBe(true);
    expect(r.red?.failure).toContain('log line 100');
    expect(r.red?.failure).toContain('log line 41');
    expect(r.red?.failure).not.toContain('log line 40\n');
  });

  it('reads the log when the printed path has a double slash after the temp folder', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'squad-7-'));
    writeFileSync(join(folder, 'check-02-parse.log'), Array.from({ length: 100 }, (_, i) => `log line ${i + 1}`).join('\n'));
    const printed = `${tmpdir()}//${basename(folder)}/check-02-parse.log`;
    const { deps } = setup({ status: 1, stdout: `RED after step 02-parse: see ${printed}\n` });
    const r = await deps.steps('/wt/7', '/tasks/7', { number: 7 });
    expect(r.red?.failure.startsWith(`RED after step 02-parse: see ${printed}\n`)).toBe(true);
    expect(r.red?.failure).toContain('log line 100');
    expect(r.red?.failure).not.toContain('log line 40\n');
  });

  it('uses the last RED line, not a RED after line the coder printed earlier', async () => {
    const log = checkLog(7, '03-emit', 3);
    const stdout = 'RED after step 01-coder: coder run failed (exit 1)\n'
      + `RED after step 03-emit: see ${log}\n`;
    const { deps } = setup({ status: 1, stdout });
    const r = await deps.steps('/wt/7', '/tasks/7', { number: 7 });
    expect(r.red?.step).toBe('03-emit');
    expect(r.red?.failure.split('\n')[0]).toBe(`RED after step 03-emit: see ${log}`);
  });

  it('reads no log for a path outside a squad-<n>- folder, and gives only the RED line', async () => {
    const folder = join(tmp(), 'other-7');
    mkdirSync(folder, { recursive: true });
    const log = join(folder, 'check-02-parse.log');
    writeFileSync(log, 'secret tail\n');
    const { deps } = setup({ status: 1, stdout: `RED after step 02-parse: see ${log}\n` });
    const r = await deps.steps('/wt/7', '/tasks/7', { number: 7 });
    expect(r.red).toEqual({ step: '02-parse', failure: `RED after step 02-parse: see ${log}`, missing: [] });
  });

  it('reads no log through a symbolic link, and gives only the RED line', async () => {
    const target = checkLog(7, '02-parse', 5);
    const log = join(mkdtempSync(join(tmpdir(), 'squad-7-')), 'check-02-parse.log');
    symlinkSync(target, log);
    const { deps } = setup({ status: 1, stdout: `RED after step 02-parse: see ${log}\n` });
    const r = await deps.steps('/wt/7', '/tasks/7', { number: 7 });
    expect(r.red).toEqual({ step: '02-parse', failure: `RED after step 02-parse: see ${log}`, missing: [] });
  });

  it('reads no log in a squad-<n>- folder that is not directly inside the temp folder', async () => {
    const folder = join(tmp(), 'squad-7-abc123');
    mkdirSync(folder, { recursive: true });
    const log = join(folder, 'check-02-parse.log');
    writeFileSync(log, 'secret tail\n');
    const { deps } = setup({ status: 1, stdout: `RED after step 02-parse: see ${log}\n` });
    const r = await deps.steps('/wt/7', '/tasks/7', { number: 7 });
    expect(r.red).toEqual({ step: '02-parse', failure: `RED after step 02-parse: see ${log}`, missing: [] });
  });

  it('reads no log for a file that is not check-<step>.log', async () => {
    const log = checkLog(7, 'other', 5);
    const { deps } = setup({ status: 1, stdout: `RED after step 02-parse: see ${log}\n` });
    const r = await deps.steps('/wt/7', '/tasks/7', { number: 7 });
    expect(r.red?.failure).toBe(`RED after step 02-parse: see ${log}`);
  });

  it('gives the missing paths of a not-touched red, with the files line above its RED line in the failure', async () => {
    const stdout = '=== #7 step 02-parse\nfiles check: missing src/a.ts, src/b.ts\n'
      + 'RED after step 02-parse: files listed in the task were not touched\n';
    const { deps } = setup({ status: 1, stdout });
    const r = await deps.steps('/wt/7', '/tasks/7', { number: 7 });
    expect(r.red?.missing).toEqual(['src/a.ts', 'src/b.ts']);
    expect(r.red?.failure).toBe('files check: missing src/a.ts, src/b.ts\n'
      + 'RED after step 02-parse: files listed in the task were not touched');
  });

  it('gives a null red for RED before step and for a bad squad config', async () => {
    const before = setup({ status: 1, stdout: 'RED before step 02-parse: listed in Files but kept out\n' });
    expect((await before.deps.steps('/wt/7', '/tasks/7', { number: 7 })).red).toBeNull();
    const config = setup({ status: 1, stdout: 'RED: bad squad config\n' });
    expect((await config.deps.steps('/wt/7', '/tasks/7', { number: 7 })).red).toBeNull();
  });

  it('gives a null red for a green run', async () => {
    const { deps } = setup({ status: 0, stdout: 'ALL GREEN #7\n' });
    expect((await deps.steps('/wt/7', '/tasks/7', { number: 7 })).red).toBeNull();
  });
});

describe('steps red after a refused commit', () => {
  it('keeps the RED line and the hook text that stands after it, from stdout and stderr', async () => {
    const { deps } = setup({
      status: 1,
      stdout: 'RED after step 02-parse: commit failed\n',
      stderr: 'hook: lint failed\nhook: 2 errors\n',
    });
    const r = await deps.steps('/wt/7', '/tasks/7', { number: 7 });
    expect(r.red?.step).toBe('02-parse');
    expect(r.red?.failure).toBe('RED after step 02-parse: commit failed\nhook: lint failed\nhook: 2 errors');
  });

  it('gives the RED line alone when nothing stands after it', async () => {
    const { deps } = setup({ status: 1, stdout: 'RED after step 02-parse: commit failed\n\n' });
    const r = await deps.steps('/wt/7', '/tasks/7', { number: 7 });
    expect(r.red?.failure).toBe('RED after step 02-parse: commit failed');
  });

  it('keeps only the last 20 lines of the text after a refused commit', async () => {
    const hook = Array.from({ length: 30 }, (_, i) => `hook line ${i + 1}`).join('\n');
    const { deps } = setup({ status: 1, stdout: 'RED after step 02-parse: commit failed\n', stderr: `${hook}\n` });
    const r = await deps.steps('/wt/7', '/tasks/7', { number: 7 });
    expect(r.red?.failure.split('\n')).toHaveLength(21);
    expect(r.red?.failure.startsWith('RED after step 02-parse: commit failed\nhook line 11\n')).toBe(true);
  });

  it('leaves the text after another red reason out of the failure', async () => {
    const { deps } = setup({
      status: 1,
      stdout: 'RED after step 02-parse: coder run failed (exit 1)\n',
      stderr: 'some stderr\n',
    });
    const r = await deps.steps('/wt/7', '/tasks/7', { number: 7 });
    expect(r.red?.failure).toBe('RED after step 02-parse: coder run failed (exit 1)');
  });
});

describe('steps adopt', () => {
  it('passes the adopt paths to steps.sh as SQUAD_ADOPT, joined with commas', async () => {
    const { deps, stageCalls } = setup({ status: 0 });
    await deps.steps('/wt/7', '/tasks/7', { number: 7 }, ['src/a.ts', 'tests/b.ts']);
    expect(stageCalls[0].opts.env.SQUAD_ADOPT).toBe('src/a.ts,tests/b.ts');
  });

  it('leaves SQUAD_ADOPT unset when adopt is empty, even if the runner environment sets it', async () => {
    const before = env.SQUAD_ADOPT;
    process.env.SQUAD_ADOPT = 'stale.ts';
    try {
      const { deps, stageCalls } = setup({ status: 0 });
      await deps.steps('/wt/7', '/tasks/7', { number: 7 });
      expect(stageCalls[0].opts.env).not.toHaveProperty('SQUAD_ADOPT');
    } finally {
      if (before === undefined) delete process.env.SQUAD_ADOPT;
      else process.env.SQUAD_ADOPT = before;
    }
  });
});

describe('leftovers', () => {
  it('lists the changed paths, leaving out the task folder and a name with a comma', () => {
    const status = ' M src/a.ts\0?? tools/squad/tasks/559/01-x.md\0?? docs/a,b.md\0?? tests/new.ts\0';
    const execCalls: Call[] = [];
    const deps = makeDeps({
      repo: '/repo', home: tmp(), runner: '/runner', gh: FAKE_GH, stage: async () => ({ status: 0 }),
      exec: (cmd: string, args: string[]) => {
        execCalls.push({ cmd, args });
        return { status: 0, stdout: status, stderr: '' };
      },
    });
    expect(deps.leftovers('/wt/7')).toEqual(['src/a.ts', 'tests/new.ts']);
    expect(execCalls[0].args).toEqual(['-C', '/wt/7', 'status', '--porcelain=v1', '-z', '--untracked-files=all']);
  });
});

describe('changed', () => {
  it('splits the NUL-separated names git gives, diffed against origin/main...HEAD', () => {
    const execCalls: Call[] = [];
    const deps = makeDeps({
      repo: '/repo', home: tmp(), runner: '/runner', gh: FAKE_GH, stage: async () => ({ status: 0 }),
      exec: (cmd: string, args: string[]) => {
        execCalls.push({ cmd, args });
        return { status: 0, stdout: 'src/a.ts\0docs/a,b.md\0', stderr: '' };
      },
    });
    expect(deps.changed('/wt/7')).toEqual(['src/a.ts', 'docs/a,b.md']);
    expect(execCalls[0].args).toEqual(['-C', '/wt/7', 'diff', '-z', '--name-only', 'origin/main...HEAD']);
  });
});

describe('discard', () => {
  it('runs reset --hard before clean -fd, and never passes -x', () => {
    const { deps, execCalls } = setup({ status: 0 });
    deps.discard('/wt/7', 7, []);
    expect(execCalls.map((c) => c.args)).toEqual([
      ['-C', '/wt/7', 'reset', '--hard', 'HEAD'],
      ['-C', '/wt/7', 'clean', '-fd'],
    ]);
    expect(execCalls.every((c) => !c.args.includes('-x'))).toBe(true);
  });

  it('throws through must when reset fails', () => {
    const home = tmp();
    const deps = makeDeps({
      repo: '/repo', home, runner: '/runner', gh: FAKE_GH, stage: async () => ({ status: 0 }),
      exec: (_cmd: string, args: string[]) => (args.includes('reset')
        ? { status: 1, stdout: '', stderr: 'fatal: bad\nmore' }
        : { status: 0, stdout: '', stderr: '' }),
    });
    expect(() => deps.discard('/wt/7', 7, [])).toThrow('git reset: fatal: bad');
  });
});

describe('discard removes the named task files on a real repository', () => {
  it('restores the tracked file and removes the untracked one and the named tasks, keeping task 01 and node_modules', { timeout: 20000 }, () => {
    const repo = join(tmp(), 'flow-tower');
    mkdirSync(repo, { recursive: true });
    const git = (args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
    git(['init', '-q']);
    git(['config', 'user.email', 'squad@example.com']);
    git(['config', 'user.name', 'squad']);
    writeFileSync(join(repo, '.gitignore'), 'tools/squad/tasks/*\nnode_modules\n');
    writeFileSync(join(repo, 'tracked.txt'), 'original\n');
    git(['add', '.gitignore', 'tracked.txt']);
    git(['commit', '-q', '-m', 'init']);
    writeFileSync(join(repo, 'tracked.txt'), 'changed\n');
    writeFileSync(join(repo, 'untracked.txt'), 'new\n');
    mkdirSync(join(repo, 'node_modules'));
    writeFileSync(join(repo, 'node_modules', 'dep.js'), 'dep\n');
    const taskDir = join(repo, 'tools', 'squad', 'tasks', '7');
    mkdirSync(taskDir, { recursive: true });
    for (const name of ['01-a.md', '02-b.md', '03-c.md']) writeFileSync(join(taskDir, name), `${name}\n`);
    const realExec = (cmd: string, args: string[], opts?: any) => {
      const r = spawnSync(cmd, args, { encoding: 'utf8', ...opts });
      return { status: r.status, stdout: r.stdout, stderr: r.stderr };
    };
    const deps = makeDeps({ repo: tmp(), home: tmp(), exec: realExec, runner: '/runner', gh: FAKE_GH, stage: async () => ({ status: 0 }) });

    deps.discard(repo, 7, ['02-b.md', '03-c.md', '04-none.md']);

    expect(readFileSync(join(repo, 'tracked.txt'), 'utf8')).toBe('original\n');
    expect(existsSync(join(repo, 'untracked.txt'))).toBe(false);
    expect(existsSync(join(taskDir, '02-b.md'))).toBe(false);
    expect(existsSync(join(taskDir, '03-c.md'))).toBe(false);
    expect(existsSync(join(taskDir, '01-a.md'))).toBe(true);
    expect(existsSync(join(repo, 'node_modules', 'dep.js'))).toBe(true);
  });
});
