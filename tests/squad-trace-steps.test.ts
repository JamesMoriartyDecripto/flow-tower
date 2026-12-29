import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openStore } from '../tools/squad/trace-store.mjs';
import { SOURCE, tracePath } from '../tools/squad/trace.mjs';

const squad = fileURLToPath(new URL('../tools/squad/', import.meta.url));
const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();

let tmp: string;
beforeEach(() => { tmp = mkdtempSync(join(tmpdir(), 'squad-trace-steps-')); });
afterEach(() => { rmSync(tmp, { recursive: true, force: true }); });

// Tracing on: config.json in the user folder sets it, and the ledger beside the store names where runs.db goes.
function traceEnv(tracing: boolean): Record<string, string> {
  const home = join(tmp, 'home');
  mkdirSync(home, { recursive: true });
  writeFileSync(join(home, 'config.json'), JSON.stringify({ tracing }));
  return { PATH: process.env.PATH ?? '', FLOW_TOWER_HOME: home, SQUAD_LEDGER: join(tmp, 'ledger', 'squad-costs.jsonl'), FLOW_TOWER_URL: 'http://127.0.0.1:1' };
}

// The start time is now: the store prunes rows older than its keep period when it opens.
function addArgs(repo: string, kind: string, extra: string[] = []): string[] {
  return ['add', '--repo', repo, '--job', '525', '--kind', kind, '--name', 'project check', '--status', 'ok', '--started', String(Date.now()), ...extra];
}

type Row = { kind: string; name: string; phase: string; status: string; output?: string; data: unknown; started: number; ended: number };

describe('trace.mjs add (#525)', () => {
  it('writes the check it is given to the store, with its output file text', async () => {
    const repo = join(tmp, 'repo');
    mkdirSync(repo);
    const log = join(tmp, 'check.log');
    writeFileSync(log, 'all tests passed\n');
    const env = traceEnv(true);
    const r = spawnSync(process.execPath, [join(squad, 'trace.mjs'), ...addArgs(repo, 'check', ['--phase', '01-one', '--output-file', log])], { encoding: 'utf8', env });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
    const store = await openStore(tracePath(env));
    const rows: Row[] = store.events({ source: SOURCE, project: 'repo', job: '525' });
    store.close();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'check', name: 'project check', status: 'ok', phase: '01-one', output: 'all tests passed\n' });
  });

  it('without --started, writes an event whose start and end fall within the call', async () => {
    const repo = join(tmp, 'repo');
    mkdirSync(repo);
    const env = traceEnv(true);
    const args = ['add', '--repo', repo, '--job', '525', '--kind', 'commit', '--name', 'project check', '--status', 'ok'];
    const before = Date.now();
    const r = spawnSync(process.execPath, [join(squad, 'trace.mjs'), ...args], { encoding: 'utf8', env });
    const after = Date.now();
    expect(r.status).toBe(0);
    const store = await openStore(tracePath(env));
    const rows: Row[] = store.events({ source: SOURCE, project: 'repo', job: '525' });
    store.close();
    expect(rows).toHaveLength(1);
    expect(rows[0].started).toBeGreaterThanOrEqual(before);
    expect(rows[0].ended).toBeLessThanOrEqual(after);
  });

  it('exits 0 and creates no store when tracing is off', () => {
    const repo = join(tmp, 'repo');
    mkdirSync(repo);
    const env = traceEnv(false);
    const r = spawnSync(process.execPath, [join(squad, 'trace.mjs'), ...addArgs(repo, 'check')], { encoding: 'utf8', env });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
    expect(existsSync(tracePath(env))).toBe(false);
  });

  it('exits 0 with one usage line on stderr for a bad --kind, and writes nothing', () => {
    const repo = join(tmp, 'repo');
    mkdirSync(repo);
    const env = traceEnv(true);
    const r = spawnSync(process.execPath, [join(squad, 'trace.mjs'), ...addArgs(repo, 'bogus')], { encoding: 'utf8', env });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
    expect(r.stderr).toMatch(/^usage: node tools\/squad\/trace\.mjs add /);
    expect(existsSync(tracePath(env))).toBe(false);
  });
});

describe('trace.mjs add with an empty --started (#525)', () => {
  it('writes an event that starts within the call, not at 1970', async () => {
    const repo = join(tmp, 'repo');
    mkdirSync(repo);
    const env = traceEnv(true);
    const args = ['add', '--repo', repo, '--job', '525', '--kind', 'check', '--name', 'project check', '--status', 'ok', '--started', ''];
    const before = Date.now();
    const r = spawnSync(process.execPath, [join(squad, 'trace.mjs'), ...args], { encoding: 'utf8', env });
    const after = Date.now();
    expect(r.status).toBe(0);
    const store = await openStore(tracePath(env));
    const rows: Row[] = store.events({ source: SOURCE, project: 'repo', job: '525' });
    store.close();
    expect(rows).toHaveLength(1);
    expect(rows[0].started).toBeGreaterThanOrEqual(before);
    expect(rows[0].started).toBeLessThanOrEqual(after);
  });
});

describe('steps.sh records its checks and commits (#525)', () => {
  // A copy of the squad folder whose run.mjs is a fake coder: it writes one file in the repo's src folder.
  function setup(checkCommand: string) {
    const copy = join(tmp, 'squad');
    cpSync(squad, copy, { recursive: true });
    writeFileSync(join(copy, 'run.mjs'), [
      "import { writeFileSync } from 'node:fs';",
      "const repo = process.argv[process.argv.indexOf('--repo') + 1];",
      'writeFileSync(`${repo}/src/feature.ts`, `export const step = ${JSON.stringify(process.env.SQUAD_STEP)};\\n`);',
      '',
    ].join('\n'));
    const repo = join(tmp, 'repo');
    mkdirSync(join(repo, 'src'), { recursive: true });
    mkdirSync(join(repo, 'tools', 'squad'), { recursive: true });
    writeFileSync(join(repo, 'src', '.gitkeep'), '');
    writeFileSync(join(repo, 'tools', 'squad', 'squad.json'), JSON.stringify({ commands: { check: checkCommand } }));
    git(repo, 'init', '-q', '-b', 'main');
    git(repo, 'config', 'user.name', 't');
    git(repo, 'config', 'user.email', 't@t');
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'base');
    const tasks = join(tmp, 'tasks');
    mkdirSync(tasks);
    writeFileSync(join(tasks, '01-one.md'), 'Add the feature.\n');
    const scratch = join(tmp, 'scratch');
    mkdirSync(scratch);
    const env = { ...traceEnv(true), NODE: process.execPath, REPO: repo, TMPDIR: scratch, CODER_MODEL: 'fake' };
    const steps = (): ReturnType<typeof spawnSync> => spawnSync('bash', [join(copy, 'steps.sh'), '525', tasks, 'src', 'Feature title'], {
      encoding: 'utf8', env, timeout: 60_000,
    });
    const events = async (): Promise<Row[]> => {
      const store = await openStore(tracePath(env));
      const rows: Row[] = store.events({ source: SOURCE, project: 'repo', job: '525' });
      store.close();
      return rows;
    };
    return { repo, steps, events };
  }

  it('leaves an ok check and a commit with data.commit at HEAD, both named for the step', { timeout: 60_000 }, async () => {
    const { repo, steps, events } = setup('node -e process.exit(0)');
    const r = steps();
    expect(r.status).toBe(0);
    const head = git(repo, 'rev-parse', 'HEAD');
    const rows = await events();
    expect(rows.map((x) => [x.kind, x.name, x.phase, x.status])).toEqual([
      ['check', 'project check', '01-one', 'ok'],
      ['commit', 'Feature title, step 01-one (#525)', '01-one', 'ok'],
    ]);
    expect(rows[1].data).toEqual({ commit: head });
  });

  it('leaves an error check and no commit when the check is red', { timeout: 60_000 }, async () => {
    const { steps, events } = setup('node -e process.exit(1)');
    const r = steps();
    expect(r.status).toBe(1);
    const rows = await events();
    expect(rows.map((x) => [x.kind, x.name, x.phase, x.status])).toEqual([
      ['check', 'project check', '01-one', 'error'],
    ]);
    expect(readFileSync(join(tmp, 'tasks', '01-one.md'), 'utf8')).toContain('Add the feature.');
  });

  it('starts the commit no earlier than the check ends, so the commit does not seem to last as long as the check', { timeout: 60_000 }, async () => {
    const { steps, events } = setup('node -e process.exit(0)');
    const r = steps();
    expect(r.status).toBe(0);
    const rows = await events();
    const check = rows.find((x) => x.kind === 'check');
    const commit = rows.find((x) => x.kind === 'commit');
    expect(check).toBeDefined();
    expect(commit).toBeDefined();
    expect(commit!.started).toBeGreaterThanOrEqual(check!.ended);
  });

  it('gives the fake role run row the step name as its phase', { timeout: 60_000 }, async () => {
    const { steps } = setup('node -e process.exit(0)');
    writeFileSync(join(tmp, 'squad', 'run.mjs'), [
      "import { writeFileSync } from 'node:fs';",
      "import { openTrace } from './trace.mjs';",
      "const repo = process.argv[process.argv.indexOf('--repo') + 1];",
      'writeFileSync(`${repo}/src/feature.ts`, `export const step = ${JSON.stringify(process.env.SQUAD_STEP)};\\n`);',
      "const trace = await openTrace(process.env, { project: 'repo', job: '525', phase: process.env.SQUAD_STEP });",
      "trace.startRun({ id: 'run-1', agent: 'coder', started: Date.now() });",
      'trace.close();',
      '',
    ].join('\n'));
    expect(steps().status).toBe(0);
    const store = await openStore(tracePath(traceEnv(true)));
    const runs = store.runs({ source: SOURCE, project: 'repo', job: '525' }) as { phase: string }[];
    store.close();
    expect(runs.map((r) => r.phase)).toEqual(['01-one']);
  });
});

describe('trace.mjs add stores no line of a private key that starts before the cut (#525)', () => {
  it('leaves none of the key lines in the stored output, and keeps the text after the key', async () => {
    const repo = join(tmp, 'repo');
    mkdirSync(repo);
    const keyBody = 'MIIEowIBAAKCAQEAu1SU1LfVLPHCozMxH2Mo4lgOEePzNm0tRgeLezV6ffAt0gunVTLw7onLRnrq0';
    const keyLines = ['-----BEGIN RSA PRIVATE KEY-----', keyBody, keyBody, '-----END RSA PRIVATE KEY-----'];
    const log = join(tmp, 'check.log');
    // The key starts at 1,000 characters; the cut of the last 40,000 falls inside it.
    writeFileSync(log, `${'b'.repeat(1000)}${keyLines.join('\n')}\n${'c'.repeat(39_900)}`);
    const env = traceEnv(true);
    const r = spawnSync(process.execPath, [join(squad, 'trace.mjs'), ...addArgs(repo, 'check', ['--output-file', log])], { encoding: 'utf8', env });
    expect(r.status).toBe(0);
    const store = await openStore(tracePath(env));
    const rows: Row[] = store.events({ source: SOURCE, project: 'repo', job: '525' });
    store.close();
    expect(rows).toHaveLength(1);
    for (const line of keyLines) expect(rows[0].output).not.toContain(line);
    expect(rows[0].output).toContain('c'.repeat(100));
  });
});
