import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, describe, expect, it } from 'vitest';
import { openStore } from '../tools/squad/trace-store.mjs';
import { cleanEnv } from './fixtures/clean-env';

const CLI = resolve('bin/flow-tower.js');
const root = mkdtempSync(join(tmpdir(), 'flow-tower-analysis-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const DAY = 86_400_000;
// Three days back, so the jobs of this test sit inside the store's keep window.
const NOW = Date.now() - 4 * DAY;
const USAGE_LINE = 'usage: flow-tower analysis <tower> [--since <date>] [--last <n>] [--json]\n';
const FEW = 'Few jobs: these are examples, not a trend.';

let cases = 0;

/** A fresh user folder with no config.json, so recording is off, and a tower file named Quiet Tower. */
function caseFolders() {
  const n = cases++;
  const home = join(root, `home-${n}`);
  const dir = join(root, `case-${n}`);
  mkdirSync(home, { recursive: true });
  mkdirSync(join(dir, 'towers'), { recursive: true });
  const tower = join(dir, 'towers', 'quiet.tower.yaml');
  writeFileSync(tower, [
    'name: Quiet Tower',
    'layers:',
    '  - id: top',
    '    title: Top',
    '    nodes:',
    '      - { id: lead, match: ["agent:main"] }',
    '',
  ].join('\n'));
  return { home, tower };
}

/** One job of one source: a finished run at `started`, a tool call that carries a prompt, and an issue with a title. */
function jobRows(source: string, job: string, started: number, tower = 'Quiet Tower') {
  return {
    source,
    project: 'app',
    tower,
    job,
    runs: [{ id: `${source}-${job}-r1`, agent: 'main', node: 'lead', started, ended: started + 60_000, outcome: 'finish', cost: 0.5 }],
    events: [
      { id: `${source}-${job}-e1`, runId: `${source}-${job}-r1`, kind: 'call', name: 'Bash', started, ended: started + 1000, status: 'ok', input: 'PROMPT-SECRET-7' },
      { id: `${source}-${job}-e2`, kind: 'issue', started, ended: started, data: { title: 'TITLE-SECRET-7' } },
    ],
  };
}

async function storeJobs(home: string, jobs: ReturnType<typeof jobRows>[]) {
  const store = await openStore(join(home, 'runs.db'));
  try {
    store.replaceJobs(jobs);
  } finally {
    store.close();
  }
}

function analysis(home: string, args: string[], extra: NodeJS.ProcessEnv = {}) {
  const env = cleanEnv({ FLOW_TOWER_HOME: home, ...extra });
  delete env.SQUAD_LEDGER;
  return spawnSync(process.execPath, [CLI, 'analysis', ...args], { cwd: root, encoding: 'utf8', timeout: 30_000, env });
}

/** Three jobs of trial-bot, one a day, the last one at NOW + 2 days. */
const threeJobs = () => [0, 1, 2].map((i) => jobRows('trial-bot', `run-${i + 1}`, NOW + i * DAY));

describe('analysis (#588): the figures in text and JSON', () => {
  it('prints one block per source with the jobs, the usual values and each node, from the store alone', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, threeJobs());
    const r = analysis(home, [tower]);
    expect(r.status).toBe(0);
    expect(r.stderr).toBe('');
    expect(r.stdout.startsWith('trial-bot\n  3 jobs, ')).toBe(true);
    expect(r.stdout).toContain('lead: in 3 jobs, 3 runs, 3 finished, cost ');
    expect(r.stdout).toContain('Endings: yes 0 · not yet 0 · no 0 · not recorded 3');
    expect(r.stdout).not.toContain(FEW);
  });

  it('prints the same figures as JSON, with no comparison without --since', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, threeJobs());
    const r = analysis(home, [tower, '--json']);
    expect(r.status).toBe(0);
    const json = JSON.parse(r.stdout);
    expect(json.tower).toBe('Quiet Tower');
    expect(json.sources).toHaveLength(1);
    expect(json.sources[0]).toMatchObject({ source: 'trial-bot' });
    expect(json.sources[0].figures.jobs).toBe(3);
    expect(json.sources[0]).not.toHaveProperty('comparison');
  });

  it('keeps the jobs of two sources apart, the one with most jobs first', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, [...threeJobs(), jobRows('other-bot', 'run-1', NOW)]);
    const json = JSON.parse(analysis(home, [tower, '--json']).stdout);
    expect(json.sources.map((s: { source: string }) => s.source)).toEqual(['trial-bot', 'other-bot']);
    expect(json.sources.map((s: { figures: { jobs: number } }) => s.figures.jobs)).toEqual([3, 1]);
    const text = analysis(home, [tower]).stdout;
    expect(text.indexOf('trial-bot\n')).toBeLessThan(text.indexOf('other-bot\n'));
  });

  it('ends the text with the few-jobs line when a source has fewer than three jobs', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, [...threeJobs(), jobRows('other-bot', 'run-1', NOW)]);
    const r = analysis(home, [tower]);
    expect(r.status).toBe(0);
    expect(r.stdout.endsWith(`${FEW}\n`)).toBe(true);
  });

  it('takes the most recent jobs by end with --last, here the newest one alone', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, threeJobs());
    const json = JSON.parse(analysis(home, [tower, '--last', '1', '--json']).stdout);
    expect(json.sources[0].figures.jobs).toBe(1);
    expect(json.sources[0].figures.from).toBe(NOW + 2 * DAY);
  });

  it('compares the jobs before and after --since, with the counts of each side', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, threeJobs());
    const since = new Date(NOW + 1.5 * DAY).toISOString();
    const r = analysis(home, [tower, '--since', since]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('2 jobs before, 1 job after');
    expect(r.stdout).toContain('Start to end: before 1 min, after 1 min, too few jobs to compare');
    const json = JSON.parse(analysis(home, [tower, '--since', since, '--json']).stdout);
    expect(json.sources[0].comparison.before.jobs).toBe(2);
    expect(json.sources[0].comparison.after.jobs).toBe(1);
  });

  it('lists no node as changed when its share, cost and time are the same on both sides', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, threeJobs());
    const r = analysis(home, [tower, '--since', new Date(NOW + 1.5 * DAY).toISOString()]);
    expect(r.stdout).toContain('  Nodes that changed: none\n');
  });

  it('lists no changed node when two sides have the same figures and a different number of runs', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    const HOUR = 3_600_000;
    const twoRuns = (job: string, started: number) => {
      const row = jobRows('trial-bot', job, started);
      const runId = `${job}-r2`;
      const runs = [...row.runs, { ...row.runs[0], id: runId, started: started + 60_000, ended: started + 120_000 }];
      const call = { id: `${job}-e3`, runId, kind: 'call', name: 'Bash', started: started + 60_000, ended: started + 61_000, status: 'ok', input: 'x' };
      return { ...row, runs, events: [...row.events, call] };
    };
    const before = [0, 1, 2].map((i) => jobRows('trial-bot', `run-${i + 1}`, NOW + i * HOUR));
    const after = [3, 4, 5].map((i) => twoRuns(`run-${i + 1}`, NOW + i * HOUR));
    await storeJobs(home, [...before, ...after]);
    const since = new Date(NOW + 2.5 * HOUR).toISOString();
    const r = analysis(home, [tower, '--since', since]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('  Nodes that changed: none\n');
    const json = JSON.parse(analysis(home, [tower, '--since', since, '--json']).stdout);
    expect(json.sources[0].comparison.nodes).toEqual([
      expect.objectContaining({ node: 'lead', before: expect.objectContaining({ runs: 3 }), after: expect.objectContaining({ runs: 6 }) }),
    ]);
  });

  it('leaves out the failed calls and the objections of a node that has none', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, threeJobs());
    const text = analysis(home, [tower]).stdout;
    expect(text).toContain('lead: in 3 jobs, 3 runs, 3 finished, cost ');
    expect(text).not.toContain('calls failed');
    expect(text).not.toContain('objections');
  });

  it('reads a date alone as midnight on the local clock, so a job at 02:00 UTC is before it', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    const day = new Date(NOW).toISOString().slice(0, 10);
    await storeJobs(home, [jobRows('trial-bot', 'run-1', Date.parse(`${day}T02:00:00Z`))]);
    const json = JSON.parse(analysis(home, [tower, '--since', day, '--json'], { TZ: 'America/New_York' }).stdout);
    expect(json.sources[0].comparison.before.jobs).toBe(1);
    expect(json.sources[0].comparison.after.jobs).toBe(0);
  });

  it('says how many older jobs --last left out, in text and JSON, and none when all are read', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, threeJobs());
    const two = analysis(home, [tower, '--last', '2']).stdout;
    expect(two).toContain('  1 older job not read: --last takes up to 500\n');
    expect(two).toContain('  2 jobs, from ');
    expect(analysis(home, [tower, '--last', '1']).stdout).toContain('  2 older jobs not read: --last takes up to 500\n');
    expect(analysis(home, [tower, '--last', '3']).stdout).not.toContain('not read');
    const json = JSON.parse(analysis(home, [tower, '--last', '1', '--json']).stdout);
    expect(json.sources[0]).toMatchObject({ read: 1, older: 2 });
  });

  it('says how many jobs run across the date that --since gives', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    const row = jobRows('trial-bot', 'long-1', NOW);
    await storeJobs(home, [{ ...row, runs: [{ ...row.runs[0], ended: NOW + DAY }], events: [{ ...row.events[0], ended: NOW + DAY }] }]);
    const r = analysis(home, [tower, '--since', new Date(NOW + DAY / 2).toISOString()]);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/Since .*: 0 jobs before, 0 jobs after, 1 across it\n/);
  });

  it('keeps a prompt and a title that the store holds out of the output', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, threeJobs());
    const text = analysis(home, [tower]).stdout;
    const json = analysis(home, [tower, '--json']).stdout;
    for (const out of [text, json]) {
      expect(out).not.toContain('PROMPT-SECRET-7');
      expect(out).not.toContain('TITLE-SECRET-7');
    }
  });

  it('matches the jobs of a tower whose name differs only in letter case', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, [0, 1, 2].map((i) => jobRows('trial-bot', `run-${i + 1}`, NOW + i * DAY, 'QUIET TOWER')));
    const json = JSON.parse(analysis(home, [tower, '--json']).stdout);
    expect(json.sources[0].figures.jobs).toBe(3);
  });

  it('leaves the store file as it was', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, threeJobs());
    const before = readFileSync(join(home, 'runs.db'));
    expect(analysis(home, [tower]).status).toBe(0);
    expect(readFileSync(join(home, 'runs.db'))).toEqual(before);
  });
});

describe('analysis (#588): refused input and missing jobs', () => {
  it('prints the usage and exits 2 with no tower', { timeout: 30_000 }, () => {
    const { home } = caseFolders();
    const r = analysis(home, []);
    expect(r.status).toBe(2);
    expect(r.stderr).toBe(USAGE_LINE);
  });

  it('refuses a --last that is not a whole number from 1 to 500', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, threeJobs());
    for (const last of ['0', '501', '1.5', 'x']) {
      const r = analysis(home, [tower, '--last', last]);
      expect(r.status).toBe(2);
      expect(r.stderr).toBe('--last takes a whole number from 1 to 500\n');
    }
    expect(analysis(home, [tower, '--last', '500']).status).toBe(0);
  });

  it('refuses a --since that Date.parse does not read', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, threeJobs());
    const r = analysis(home, [tower, '--since', 'not-a-date']);
    expect(r.status).toBe(2);
    expect(r.stderr).toBe('--since takes a date such as 2026-12-18 or 2026-12-18T15:30, not "not-a-date"\n');
  });

  it('refuses a date the calendar does not have, such as February 31, with or without a time', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, threeJobs());
    for (const since of ['2026-02-31', '2026-02-31T00:00']) {
      const r = analysis(home, [tower, '--since', since]);
      expect(r.status).toBe(2);
      expect(r.stderr).toBe(`--since takes a date such as 2026-12-18 or 2026-12-18T15:30, not "${since}"\n`);
    }
    expect(analysis(home, [tower, '--since', '2026-02-28T00:00']).status).toBe(0);
  });

  it('refuses a --since that does not start with a date, such as "1"', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, threeJobs());
    const r = analysis(home, [tower, '--since', '1']);
    expect(r.status).toBe(2);
    expect(r.stderr).toBe('--since takes a date such as 2026-12-18 or 2026-12-18T15:30, not "1"\n');
  });

  it('says the store cannot be read when its version is not this one, and does not say no job names the tower', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, threeJobs());
    const db = new DatabaseSync(join(home, 'runs.db'));
    db.exec('PRAGMA user_version = 1');
    db.close();
    const r = analysis(home, [tower]);
    expect(r.status).toBe(1);
    expect(r.stderr).toBe('the recorded jobs cannot be read: they need Node 22.13 or later, and a store of this version (recording once updates it)\n');
    expect(r.stdout).toBe('');
  });

  it('says no job names the tower when there is no store, and creates none', { timeout: 30_000 }, () => {
    const { home, tower } = caseFolders();
    const r = analysis(home, [tower]);
    expect(r.status).toBe(1);
    expect(r.stderr).toBe('no recorded job names the tower "Quiet Tower": see flow-tower record\n');
    expect(r.stdout).toBe('');
  });

  it('still finds an old job of this tower when 501 newer jobs of another tower fill the store', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    const others = Array.from({ length: 501 }, (_, i) => ({
      source: 'trial-bot',
      project: 'app',
      tower: 'Other Tower',
      job: `other-${i}`,
      runs: [{ id: `other-${i}-r1`, agent: 'main', node: 'lead', started: NOW + DAY + i, ended: NOW + DAY + i + 1, outcome: 'finish', cost: 0 }],
      events: [],
    }));
    await storeJobs(home, [jobRows('trial-bot', 'old-1', NOW), ...others]);
    const json = JSON.parse(analysis(home, [tower, '--json']).stdout);
    expect(json.sources).toHaveLength(1);
    expect(json.sources[0]).toMatchObject({ source: 'trial-bot', read: 1, older: 0 });
    expect(json.sources[0].figures.jobs).toBe(1);
  });

  it('says no job names the tower when the store holds only the jobs of another tower', { timeout: 30_000 }, async () => {
    const { home, tower } = caseFolders();
    await storeJobs(home, [0, 1, 2].map((i) => jobRows('trial-bot', `run-${i + 1}`, NOW + i * DAY, 'Other Tower')));
    const r = analysis(home, [tower, '--json']);
    expect(r.status).toBe(1);
    expect(r.stderr).toBe('no recorded job names the tower "Quiet Tower": see flow-tower record\n');
  });
});
