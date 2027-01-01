import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { droppedBefore } from '../tools/squad/decide.mjs';
import { openStore } from '../tools/squad/trace-store.mjs';
import { SOURCE, tracePath } from '../tools/squad/trace.mjs';

const decide = fileURLToPath(new URL('../tools/squad/decide.mjs', import.meta.url));
const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();

type Row = { kind: string; name: string; status: string | null; data: { reason?: string; commit?: string | null } | null };

let tmp: string;
let repo: string;
let env: NodeJS.ProcessEnv;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'squad-decide-'));
  repo = join(tmp, 'repo');
  mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'main');
  git(repo, 'config', 'user.name', 't');
  git(repo, 'config', 'user.email', 't@t');
  git(repo, 'commit', '-q', '--allow-empty', '-m', 'base');
  const home = join(tmp, 'home');
  mkdirSync(home);
  writeFileSync(join(home, 'config.json'), '{"tracing": true}');
  env = { PATH: process.env.PATH ?? '', FLOW_TOWER_HOME: home, SQUAD_LEDGER: join(tmp, 'ledger', 'squad-costs.jsonl') };
});

afterEach(() => { rmSync(tmp, { recursive: true, force: true }); });

// Findings written the way run.mjs writes them: id `<run>.<n>`, name the file, data the parsed finding.
async function seed(list: { id?: string; name?: string; quote?: unknown; severity?: string; what?: string }[]) {
  const store = await openStore(tracePath(env));
  const now = Date.now();
  list.forEach((f, i) => store.addEvent({
    id: f.id ?? `run7.${i + 1}`, source: SOURCE, kind: 'finding', name: f.name ?? 'src/a.ts', status: null, project: 'repo', job: '525',
    started: now, ended: now, data: { severity: f.severity ?? 'high', what: f.what ?? 'x', quote: f.quote },
  }));
  store.close();
}

async function rows(): Promise<Row[]> {
  const store = await openStore(tracePath(env));
  const out: Row[] = store.events({ source: SOURCE, project: 'repo', job: '525' });
  store.close();
  return out;
}

const run = (...args: string[]) => spawnSync(process.execPath, [decide, ...args], { encoding: 'utf8', env, cwd: repo });

describe('decide.mjs lists and records objections (#525)', () => {
  it('lists the two findings with no outcome, then only the one left after a fix', async () => {
    await seed([{ severity: 'high', what: 'the cache is never cleared' }, { severity: 'low', what: 'a typo in the name' }]);
    const before = run('--issue', '525');
    expect(before.status).toBe(0);
    expect(before.stdout).toContain('run7.1');
    expect(before.stdout).toContain('run7.2');
    expect(before.stdout).toContain('2 of 2 objections have no outcome');

    const fixed = run('--finding', 'run7.1', '--outcome', 'fixed', '--reason', 'cleared on save', '--commit', 'HEAD', '--issue', '525');
    expect(fixed.status).toBe(0);
    expect(fixed.stdout).toBe('run7.1: fixed\n');
    const sha = git(repo, 'rev-parse', 'HEAD');
    const decision = (await rows()).find((r) => r.kind === 'decision');
    expect(decision).toMatchObject({ name: 'run7.1', status: 'fixed', data: { reason: 'cleared on save', commit: sha } });

    const after = run('--issue', '525');
    expect(after.stdout).not.toContain('run7.1');
    expect(after.stdout).toContain('run7.2');
    expect(after.stdout).toContain('1 of 2 objections have no outcome');
  });

  it('says no objections when the issue has none', () => {
    const r = run('--issue', '525');
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('no objections recorded for #525\n');
  });

  it('refuses a fix with no commit, a blank reason, an unknown outcome and an unknown finding, and writes nothing', async () => {
    await seed([{ severity: 'high', what: 'x' }]);
    const cases = [
      ['--finding', 'run7.1', '--outcome', 'fixed', '--reason', 'done', '--issue', '525'],
      ['--finding', 'run7.1', '--outcome', 'dropped', '--reason', '   ', '--issue', '525'],
      ['--finding', 'run7.1', '--outcome', 'maybe', '--reason', 'why', '--issue', '525'],
      ['--finding', 'run9.9', '--outcome', 'dropped', '--reason', 'why', '--issue', '525'],
    ];
    for (const args of cases) {
      const r = run(...args);
      expect(r.status).toBe(2);
      expect(r.stderr.trim().split('\n')).toHaveLength(1);
    }
    expect((await rows()).filter((r) => r.kind === 'decision')).toEqual([]);
  });

  it('exits 1 and says how to turn tracing on when the switch is off', () => {
    writeFileSync(join(env.FLOW_TOWER_HOME as string, 'config.json'), '{"tracing": false}');
    const r = run('--issue', '525');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('"tracing": true');
  });

  it('prints a finding whose text has a newline and an escape on one line', async () => {
    await seed([{ severity: 'medium', what: 'first line\nsecond\x1b[31m line' }]);
    const r = run('--issue', '525');
    const line = r.stdout.split('\n').find((l) => l.startsWith('run7.1'));
    expect(line).toBeDefined();
    expect(line).not.toMatch(/\p{Cc}/u);
    expect(line).toContain('first line second');
    expect(existsSync(tracePath(env))).toBe(true);
  });

  it('prints a finding with no severity and an escape in its file as one line, with - for the missing severity', async () => {
    const store = await openStore(tracePath(env));
    const now = Date.now();
    store.addEvent({
      id: 'run7.1', source: SOURCE, kind: 'finding', name: 'src\u001b[2J/a.ts', status: null, project: 'repo', job: '525',
      started: now, ended: now, data: { what: 'cleared' },
    });
    store.close();
    const r = run('--issue', '525');
    const lines = r.stdout.trimEnd().split('\n');
    expect(lines[0]).toBe('run7.1  -  src [2J/a.ts  cleared');
    expect(lines).toHaveLength(2);
    expect(lines.join('')).not.toMatch(/\p{Cc}/u);
  });
});

const indentedLineAfter = (out: string, id: string) => {
  const lines = out.split('\n');
  const at = lines.findIndex((l) => l.startsWith(`${id}  `));
  const next = at >= 0 ? lines[at + 1] : undefined;
  return next?.startsWith('  ') ? next : undefined;
};

describe('decide.mjs names an earlier drop on the same quote (#593)', () => {
  it('adds a second line naming the dropped objection, its file and line, and its reason, and still counts the objection as open', async () => {
    await seed([{ id: 'run7.1', name: 'src/a.ts', quote: 'const x = 1;' }, { id: 'run9.1', name: 'src/a.ts:12', quote: 'const x = 1;' }]);
    expect(run('--finding', 'run7.1', '--outcome', 'dropped', '--reason', 'guarded by the caller', '--issue', '525').status).toBe(0);
    const r = run('--issue', '525');
    expect(indentedLineAfter(r.stdout, 'run9.1')).toBe('  same quote as run7.1 at src/a.ts, dropped: guarded by the caller');
    expect(r.stdout).toContain('1 of 2 objections have no outcome');
  });

  it('adds no line for another file, another quote, no quote, or the same run', async () => {
    await seed([
      { id: 'run7.1', name: 'src/a.ts', quote: 'const x = 1;' },
      { id: 'run8.1', name: 'src/b.ts', quote: 'const x = 1;' },
      { id: 'run8.2', name: 'src/a.ts', quote: 'const y = 2;' },
      { id: 'run8.3', name: 'src/a.ts' },
      { id: 'run7.2', name: 'src/a.ts', quote: 'const x = 1;' },
    ]);
    expect(run('--finding', 'run7.1', '--outcome', 'dropped', '--reason', 'guarded', '--issue', '525').status).toBe(0);
    const r = run('--issue', '525');
    for (const id of ['run8.1', 'run8.2', 'run8.3', 'run7.2']) {
      expect(indentedLineAfter(r.stdout, id)).toBeUndefined();
    }
  });

  it('adds no line once the earlier drop was later fixed', async () => {
    await seed([{ id: 'run7.1', name: 'src/a.ts', quote: 'const x = 1;' }, { id: 'run9.1', name: 'src/a.ts', quote: 'const x = 1;' }]);
    expect(run('--finding', 'run7.1', '--outcome', 'dropped', '--reason', 'guarded', '--issue', '525').status).toBe(0);
    expect(run('--finding', 'run7.1', '--outcome', 'fixed', '--reason', 'now checked', '--commit', 'HEAD', '--issue', '525').status).toBe(0);
    expect(indentedLineAfter(run('--issue', '525').stdout, 'run9.1')).toBeUndefined();
  });

  it('names the last of two earlier drops', async () => {
    await seed([
      { id: 'run6.1', name: 'src/a.ts', quote: 'const x = 1;' },
      { id: 'run7.1', name: 'src/a.ts', quote: 'const x = 1;' },
      { id: 'run9.1', name: 'src/a.ts', quote: 'const x = 1;' },
    ]);
    expect(run('--finding', 'run6.1', '--outcome', 'dropped', '--reason', 'first reason', '--issue', '525').status).toBe(0);
    expect(run('--finding', 'run7.1', '--outcome', 'dropped', '--reason', 'second reason', '--issue', '525').status).toBe(0);
    expect(indentedLineAfter(run('--issue', '525').stdout, 'run9.1')).toBe('  same quote as run7.1 at src/a.ts, dropped: second reason');
  });

  it('keeps a reason with a newline on the one second line', async () => {
    await seed([{ id: 'run7.1', name: 'src/a.ts', quote: 'const x = 1;' }, { id: 'run9.1', name: 'src/a.ts', quote: 'const x = 1;' }]);
    expect(run('--finding', 'run7.1', '--outcome', 'dropped', '--reason', 'guarded\nby the caller', '--issue', '525').status).toBe(0);
    expect(indentedLineAfter(run('--issue', '525').stdout, 'run9.1')).toBe('  same quote as run7.1 at src/a.ts, dropped: guarded by the caller');
  });

  it('names no earlier drop for a finding that is not in the list', () => {
    const events = [
      { kind: 'finding', id: 'run7.1', name: 'src/a.ts', data: { quote: 'const x = 1;' } },
      { kind: 'decision', name: 'run7.1', status: 'dropped', data: { reason: 'guarded' } },
      { kind: 'finding', id: 'run9.1', name: 'src/a.ts', data: { quote: 'const x = 1;' } },
    ];
    expect(droppedBefore({ id: 'run10.1', name: 'src/a.ts', data: { quote: 'const x = 1;' } }, events)).toBeUndefined();
  });

  it('lists every finding and names no drop when a quote is not text', async () => {
    await seed([
      { id: 'run6.1', name: 'src/a.ts', quote: 42 },
      { id: 'run9.1', name: 'src/a.ts', quote: 42 },
      { id: 'run9.2', name: 'src/a.ts', quote: 'const x = 1;' },
    ]);
    expect(run('--finding', 'run6.1', '--outcome', 'dropped', '--reason', 'guarded', '--issue', '525').status).toBe(0);
    const r = run('--issue', '525');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('run9.1');
    expect(r.stdout).toContain('run9.2');
    expect(r.stdout).not.toContain('same quote as');
    expect(r.stdout).toContain('2 of 3 objections have no outcome');
  });
});
