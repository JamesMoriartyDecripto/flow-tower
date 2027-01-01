import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceJob, TraceRun } from '../src/core/trace';
import { beforeAfter, towerFigures } from '../src/app/trace/towerFigures';

const ROOT = join(import.meta.dirname, '..');
const T0 = Date.UTC(2025, 2, 4, 9, 30);
const SEC = 1e3;

function runEvent(id: string, start: number, end: number, extra: Partial<TraceRun> = {}, failed = false): TraceEvent {
  const run: TraceRun = { agent: 'developer', calls: 1, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...extra };
  return { id, phase: 0, who: 'model', kind: 'run', title: `run ${id}`, start, end, failed, run };
}

function jobOf(id: string, events: TraceEvent[]): TraceJob {
  return { id, source: 'squad', project: 'flow-tower', job: id, phases: [{ name: 'work', kind: 'work', events }] };
}

describe('towerFigures: the figures of all the jobs of one tower', () => {
  it('reports no job, no time and no node for no job', () => {
    const figures = towerFigures([]);
    expect(figures.jobs).toBe(0);
    expect(figures.from).toBeUndefined();
    expect(figures.to).toBeUndefined();
    expect(figures.nodes).toEqual([]);
    expect(figures.advice).toEqual([]);
    expect(figures.usual.durationMs).toBeUndefined();
  });

  it('adds the runs of one node across jobs: runs, finished, cost and median time', () => {
    const first = jobOf('525', [
      runEvent('a', T0, T0 + 100 * SEC, { node: 'build', cost: 0.1 }),
      runEvent('b', T0 + 100 * SEC, T0 + 150 * SEC, { node: 'build', cost: 0.3 }, true),
    ]);
    const second = jobOf('526', [runEvent('c', T0 + 1000 * SEC, T0 + 1060 * SEC, { node: 'build', cost: 0.2 })]);
    const figures = towerFigures([first, second]);
    expect(figures.jobs).toBe(2);
    expect(figures.from).toBe(T0);
    expect(figures.to).toBe(T0 + 1060 * SEC);
    expect(figures.nodes).toHaveLength(1);
    const [build] = figures.nodes;
    expect(build).toMatchObject({ node: 'build', agent: 'developer', jobs: 2, runs: 3, finished: 2, costUnknown: 0, raised: 0 });
    expect(build.cost).toBeCloseTo(0.6);
    expect(build.medianMs).toBe(60 * SEC);
  });

  it('keeps a run without a node as its agent, not under a node', () => {
    const figures = towerFigures([jobOf('525', [runEvent('a', T0, T0 + 10 * SEC)])]);
    expect(figures.nodes).toHaveLength(1);
    expect(figures.nodes[0]).toMatchObject({ node: undefined, agent: 'developer', jobs: 1, runs: 1 });
  });

  it('counts an unknown cost apart and never reads it as zero', () => {
    const figures = towerFigures([
      jobOf('525', [runEvent('a', T0, T0 + 10 * SEC, { node: 'build' }), runEvent('b', T0, T0 + 10 * SEC, { node: 'lint', cost: 0 })]),
      jobOf('526', [runEvent('c', T0, T0 + 10 * SEC, { node: 'build', cost: 0.5 })]),
    ]);
    const build = figures.nodes.find((n) => n.node === 'build');
    expect(build).toMatchObject({ cost: 0.5, costUnknown: 1 });
    expect(figures.nodes.find((n) => n.node === 'lint')).toMatchObject({ cost: 0, costUnknown: 0 });
  });

  it('gives a node with no known cost an undefined cost', () => {
    const figures = towerFigures([jobOf('525', [runEvent('a', T0, T0 + 10 * SEC, { node: 'build' })])]);
    expect(figures.nodes[0]).toMatchObject({ cost: undefined, costUnknown: 1 });
  });

  it('lists the same advice of two jobs as one line counted in two jobs', () => {
    const cut = (id: string, start: number) => [
      runEvent(`${id}a`, start, start + 10 * SEC, { node: 'build', outcome: 'truncated-answer' }),
      runEvent(`${id}b`, start + 10 * SEC, start + 20 * SEC, { node: 'build', outcome: 'finish' }),
    ];
    const figures = towerFigures([jobOf('525', cut('x', T0)), jobOf('526', cut('y', T0 + 100 * SEC))]);
    expect(figures.advice).toEqual([
      expect.objectContaining({ node: 'build', agent: 'developer', kind: 'cut', jobs: 2 }),
    ]);
  });

  it('counts how many jobs end each way', () => {
    const passed = jobOf('525', [
      { ...runEvent('g', T0, T0 + SEC), kind: 'gate', run: undefined, title: 'gate' },
    ]);
    const figures = towerFigures([passed, jobOf('526', [])]);
    expect(figures.endings).toEqual({ yes: 1, 'not yet': 0, no: 0, 'not recorded': 1 });
  });

  it('runs under plain Node with no build step, so the command can load it', () => {
    const url = pathToFileURL(join(ROOT, 'src', 'app', 'trace', 'towerFigures.ts')).href;
    const r = spawnSync(
      process.execPath,
      ['--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', `await import(${JSON.stringify(url)})`],
      { encoding: 'utf8', timeout: 20_000 },
    );
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  });
});

function plainJob(id: string, start: number, cost: number, node = 'build'): TraceJob {
  return jobOf(id, [runEvent(id, start, start + 10 * SEC, { node, cost })]);
}

function cutJob(id: string, start: number, node: string): TraceJob {
  return jobOf(id, [
    runEvent(`${id}a`, start, start + 10 * SEC, { node, outcome: 'truncated-answer' }),
    runEvent(`${id}b`, start + 10 * SEC, start + 20 * SEC, { node, outcome: 'truncated-answer' }),
  ]);
}

const SINCE = T0 + 1000 * SEC;

describe('beforeAfter: the jobs before a change beside those after it', () => {
  it('gives a word per usual figure when each side has three jobs', () => {
    const before = [plainJob('b1', T0, 0.1), plainJob('b2', T0 + 100 * SEC, 0.1), plainJob('b3', T0 + 200 * SEC, 0.1)];
    const after = [plainJob('a1', SINCE, 0.5), plainJob('a2', SINCE + 100 * SEC, 0.5), plainJob('a3', SINCE + 200 * SEC, 0.5)];
    const result = beforeAfter([...before, ...after], SINCE);
    expect(result.before.jobs).toBe(3);
    expect(result.after.jobs).toBe(3);
    expect(result.across).toBe(0);
    expect(result.rows.find((r) => r.name === 'Cost')).toMatchObject({ before: 0.1, after: 0.5, word: 'more' });
    expect(result.rows.find((r) => r.name === 'Start to end')).toMatchObject({ before: 10 * SEC, after: 10 * SEC, word: 'about the same' });
  });

  it('gives no word to a figure when one side has fewer than three jobs', () => {
    const before = [plainJob('b1', T0, 0.1), plainJob('b2', T0 + 100 * SEC, 0.1), plainJob('b3', T0 + 200 * SEC, 0.1)];
    const after = [plainJob('a1', SINCE, 0.5), plainJob('a2', SINCE + 100 * SEC, 0.5)];
    const result = beforeAfter([...before, ...after], SINCE);
    const cost = result.rows.find((r) => r.name === 'Cost');
    expect(cost).toMatchObject({ before: 0.1, after: 0.5 });
    expect(cost?.word).toBeUndefined();
  });

  it('counts a job that runs over the moment in neither side', () => {
    const before = [plainJob('b1', T0, 0.1), plainJob('b2', T0 + 100 * SEC, 0.1), plainJob('b3', T0 + 200 * SEC, 0.1)];
    const after = [plainJob('a1', SINCE + 100 * SEC, 0.1), plainJob('a2', SINCE + 200 * SEC, 0.1), plainJob('a3', SINCE + 300 * SEC, 0.1)];
    const over = jobOf('over', [runEvent('over', SINCE - 5 * SEC, SINCE + 5 * SEC, { node: 'build', cost: 0.1 })]);
    const result = beforeAfter([...before, ...after, over], SINCE);
    expect(result.across).toBe(1);
    expect(result.before.jobs).toBe(3);
    expect(result.after.jobs).toBe(3);
  });

  it('shows a node that only ran before the moment with no after side', () => {
    const lint = jobOf('l', [runEvent('l', T0, T0 + 10 * SEC, { node: 'lint', cost: 0 })]);
    const before = [lint, plainJob('b2', T0 + 100 * SEC, 0.1), plainJob('b3', T0 + 200 * SEC, 0.1)];
    const after = [plainJob('a1', SINCE, 0.1)];
    const result = beforeAfter([...before, ...after], SINCE);
    const gone = result.nodes.find((n) => n.node === 'lint');
    expect(gone).toMatchObject({ agent: 'developer', before: { runs: 1, finished: 1 } });
    expect(gone?.after).toBeUndefined();
    expect(result.nodes.find((n) => n.node === 'build')).toMatchObject({ before: { runs: 2 }, after: { runs: 1 } });
  });

  it('lists advice gone before the moment, new after it, and still on both sides', () => {
    const jobWith = (id: string, start: number, outcomes: [string, string][]) =>
      jobOf(
        id,
        outcomes.flatMap(([node, outcome]) => [
          runEvent(`${id}${node}a`, start, start + 10 * SEC, { node, outcome }),
          runEvent(`${id}${node}b`, start + 10 * SEC, start + 20 * SEC, { node, outcome }),
        ]),
      );
    const before = [0, 1, 2].map((i) =>
      jobWith(`b${i}`, T0 + i * 100 * SEC, [['old', 'truncated-answer'], ['fresh', 'finish'], ['build', 'truncated-answer']]),
    );
    const after = [0, 1, 2].map((i) =>
      jobWith(`a${i}`, SINCE + i * 100 * SEC, [['old', 'finish'], ['fresh', 'truncated-answer'], ['build', 'truncated-answer']]),
    );
    const result = beforeAfter([...before, ...after], SINCE);
    expect(result.advice.gone.map((a) => a.node)).toEqual(['old']);
    expect(result.advice.new.map((a) => a.node)).toEqual(['fresh']);
    expect(result.advice.still.map((a) => [a.node, a.kind])).toEqual([['build', 'cut']]);
    expect(result.advice.unsure).toEqual([]);
  });

  it('lists advice of a node that ran in fewer than three jobs on a side as unsure, not gone', () => {
    const result = beforeAfter([cutJob('b1', T0, 'build'), cutJob('b2', T0 + 100 * SEC, 'build'), cutJob('b3', T0 + 200 * SEC, 'build')], SINCE);
    expect(result.advice.gone).toEqual([]);
    expect(result.advice.new).toEqual([]);
    expect(result.advice.still).toEqual([]);
    expect(result.advice.unsure.map((a) => [a.node, a.kind])).toEqual([['build', 'cut']]);
  });

  it('lists the advice of a renamed node as unsure on both sides, neither gone nor new', () => {
    const before = [0, 1, 2].map((i) => cutJob(`b${i}`, T0 + i * 100 * SEC, 'old'));
    const after = [0, 1, 2].map((i) => cutJob(`a${i}`, SINCE + i * 100 * SEC, 'fresh'));
    const result = beforeAfter([...before, ...after], SINCE);
    expect(result.advice.gone).toEqual([]);
    expect(result.advice.new).toEqual([]);
    expect(result.advice.unsure.map((a) => a.node)).toEqual(['old', 'fresh']);
  });

  it('gives a word when the usual cost is zero and the cost now is not', () => {
    const before = [plainJob('z1', T0, 0), plainJob('z2', T0 + 100 * SEC, 0), plainJob('z3', T0 + 200 * SEC, 0)];
    const after = [plainJob('a1', SINCE, 0.5), plainJob('a2', SINCE + 100 * SEC, 0.5), plainJob('a3', SINCE + 200 * SEC, 0.5)];
    const result = beforeAfter([...before, ...after], SINCE);
    expect(result.rows.find((r) => r.name === 'Cost')).toMatchObject({ before: 0, word: 'more' });
  });

  it('gives no more or less when the cost is zero on both sides', () => {
    const before = [plainJob('z1', T0, 0), plainJob('z2', T0 + 100 * SEC, 0), plainJob('z3', T0 + 200 * SEC, 0)];
    const after = [plainJob('a1', SINCE, 0), plainJob('a2', SINCE + 100 * SEC, 0), plainJob('a3', SINCE + 200 * SEC, 0)];
    const result = beforeAfter([...before, ...after], SINCE);
    expect(result.rows.find((r) => r.name === 'Cost')?.word).toBe('about the same');
  });

  it('reads the whole span of 500 jobs of 400 runs on four nodes, within the time limit', { timeout: 30_000 }, () => {
    const jobs = Array.from({ length: 500 }, (_, j) =>
      jobOf(
        `job-${j}`,
        Array.from({ length: 400 }, (_, i) => {
          const start = T0 + (j * 1000 + i) * SEC;
          return runEvent(`j${j}r${i}`, start, start + SEC, { node: `node-${i % 4}`, cost: 0.01 });
        }),
      ),
    );
    const since = T0 + 250_000 * SEC;
    const result = beforeAfter(jobs, since);
    expect(result.before.jobs).toBe(250);
    expect(result.after.jobs).toBe(250);
    expect(result.across).toBe(0);
    expect(result.before.from).toBe(T0);
    expect(result.after.to).toBe(T0 + (499 * 1000 + 400) * SEC);
    const figures = towerFigures(jobs);
    expect(figures).toMatchObject({ jobs: 500, from: T0, to: T0 + (499 * 1000 + 400) * SEC });
    expect(figures.nodes.map((n) => n.key).sort()).toEqual(['node node-0', 'node node-1', 'node node-2', 'node node-3']);
  });
});
