import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULTS, loadConfig } from '../tools/squad/config.mjs';
import { acquireLock, buildDeps, isQueued, nextAction, parseArgs, stageExec } from '../tools/squad/runner.mjs';

// config.d.mts does not describe the runner limits, so the test reads them through this type.
const RUNNER = fileURLToPath(new URL('../tools/squad/runner.mjs', import.meta.url));

type Runner = { usdPerIssue: number; minutes: number; fixRounds: number; pollMinutes: number };
const runnerOf = (cfg: unknown) => (cfg as { runner: Runner }).runner;

describe('runner.mjs argument parsing', () => {
  it('reads --once, --issue and --repo', () => {
    expect(parseArgs(['--once', '--issue', '5', '--repo', 'x'])).toEqual({
      once: true, issue: 5, repo: 'x', dryRun: false,
    });
  });

  it('refuses a non-numeric issue', () => {
    expect(() => parseArgs(['--issue', 'abc'])).toThrow(/positive issue number/);
  });

  it('refuses an unknown flag', () => {
    expect(() => parseArgs(['--loop'])).toThrow(/unknown argument/);
  });
});

describe('runner.mjs --issue label rule', () => {
  it('queues an issue that carries squad:go', () => {
    expect(isQueued([{ name: 'bug' }, { name: 'squad:go' }])).toBe(true);
  });

  it('refuses an issue without the label, or with no labels', () => {
    expect(isQueued([{ name: 'bug' }])).toBe(false);
    expect(isQueued([])).toBe(false);
    expect(isQueued(undefined)).toBe(false);
  });
});

describe('runner.mjs nextAction', () => {
  it('retries a polling runner after a queue error', () => {
    expect(nextAction({ once: false, error: new Error('gh issue list failed') })).toBe('retry');
  });

  it('exits a one-shot run on the same error', () => {
    expect(nextAction({ once: true, error: new Error('gh issue list failed') })).toBe('exit');
  });
});

describe('runner.mjs through a symlinked folder', () => {
  it.skipIf(process.platform === 'win32')('runs the CLI and prints its usage error, not silence, when the path goes through a link', () => {
    const link = join(tmpdir(), `squad-runner-link-${process.pid}`);
    try {
      symlinkSync(dirname(RUNNER), link);
      // An unknown flag ends in parseArgs, before any gh or model call.
      const out = spawnSync(process.execPath, [join(link, 'runner.mjs'), '--loop'], { encoding: 'utf8' });
      expect(out.status).toBe(1);
      expect(out.stderr).toContain('unknown argument: --loop');
    } finally {
      rmSync(link, { force: true });
    }
  });
});

describe('runner.mjs lock', () => {
  let dir: string;
  let lock: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'squad-lock-'));
    lock = join(dir, 'squad-runner', 'lock');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('takes a free lock and writes our pid', () => {
    expect(acquireLock(lock, 4242, () => true)).toEqual({ ok: true });
    expect(readFileSync(lock, 'utf8')).toBe('4242');
  });

  it('refuses a lock held by a live pid', () => {
    acquireLock(lock, 111, () => true);
    expect(acquireLock(lock, 222, () => true)).toEqual({ ok: false, pid: 111 });
    expect(readFileSync(lock, 'utf8')).toBe('111');
  });

  it('replaces a stale lock whose pid is dead', () => {
    acquireLock(lock, 111, () => true);
    expect(acquireLock(lock, 222, () => false)).toEqual({ ok: true });
    expect(readFileSync(lock, 'utf8')).toBe('222');
  });
});

// The regression: makeDeps once returned no gh, so a real run called deps.gh.claim on undefined. The fakes in the core
// tests hid it, so this builds the deps exactly as main does and checks every function the core calls is there.
describe('runner.mjs buildDeps', () => {
  it('gives the core every dep and gh method it calls', () => {
    const exec = () => ({ status: 0, stdout: '', stderr: '' });
    const deps = buildDeps({ repo: '/repo', home: '/home', exec, runner: '/runner', nameWithOwner: 'o/r', stage: async () => exec() });
    for (const k of ['role', 'worktree', 'writeTasks', 'steps', 'quality', 'push', 'gate', 'spent', 'now'] as const) {
      expect(typeof deps[k], k).toBe('function');
    }
    for (const k of ['claim', 'comment', 'fail', 'done', 'draftPr']) {
      expect(typeof deps.gh[k], `gh.${k}`).toBe('function');
    }
  });
});

describe('runner.mjs stageExec', () => {
  it('resolves the status and stdout of a finished child', async () => {
    expect(await stageExec('node', ['-e', 'process.stdout.write("hi")'])).toMatchObject({ status: 0, stdout: 'hi' });
  }, 20000);

  it('kills a child that ignores SIGTERM when the deadline passes, and its group with it', async () => {
    let pid = 0;
    const started = Date.now();
    await expect(stageExec('bash', ['-c', 'trap "" TERM; sleep 30 & sleep 30'],
      { deadline: Date.now() + 300, minutes: 1, onSpawn: (c: { pid: number }) => { pid = c.pid; } }))
      .rejects.toThrow(/timeout after 1 min/);
    expect(Date.now() - started).toBeLessThan(5000);
    expect(() => process.kill(pid, 0)).toThrow();
  }, 20000);

  it('resolves status 1 when the binary is missing', async () => {
    expect(await stageExec('no-such-binary-xyz', [])).toMatchObject({ status: 1 });
  }, 20000);

  it('keeps at most the last 64 MB of stdout', async () => {
    const r = await stageExec('node', ['-e', 'process.stdout.write("x".repeat(70 * 1024 * 1024) + "END")']);
    expect(r.stdout.length).toBeLessThanOrEqual(64 * 1024 * 1024);
    expect(r.stdout.endsWith('END')).toBe(true);
  }, 60_000);
});

describe('runner limits in squad.json', () => {
  let repo: string;

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), 'squad-cfg-'));
    mkdirSync(join(repo, 'tools', 'squad'), { recursive: true });
  });
  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it('defaults include the runner limits', () => {
    expect(runnerOf(DEFAULTS)).toEqual({ usdPerIssue: 3, minutes: 90, fixRounds: 2, pollMinutes: 10 });
    expect(runnerOf(loadConfig(repo))).toEqual(runnerOf(DEFAULTS));
  });

  it('a negative usdPerIssue fails with the key named', () => {
    writeFileSync(join(repo, 'tools', 'squad', 'squad.json'), JSON.stringify({ runner: { usdPerIssue: -1 } }));
    expect(() => loadConfig(repo)).toThrow(/runner\.usdPerIssue/);
  });

  it('fixRounds may be 0', () => {
    writeFileSync(join(repo, 'tools', 'squad', 'squad.json'), JSON.stringify({ runner: { fixRounds: 0 } }));
    expect(runnerOf(loadConfig(repo)).fixRounds).toBe(0);
  });
});
