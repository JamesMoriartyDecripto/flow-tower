import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceJob, TraceRun } from '../src/core/trace';
import { towerFigures } from '../src/app/trace/towerFigures';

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
