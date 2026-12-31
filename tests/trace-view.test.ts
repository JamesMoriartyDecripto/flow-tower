import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceJob, TraceRun, TraceStep } from '../src/core/trace';
import { floorsOf, isProblem, rowsOf, toneOf, tracksOf } from '../src/app/trace/view';

function run(overrides: Partial<TraceRun> = {}): TraceRun {
  return {
    agent: 'coder',
    calls: 1,
    rebuilt: false,
    inputs: [],
    steps: [],
    files: [],
    findings: [],
    ...overrides,
  };
}

function event(id: string, start: number, end: number, overrides: Partial<TraceEvent> = {}): TraceEvent {
  return {
    id,
    phase: 0,
    who: 'model',
    kind: 'run',
    title: `coder: ${id}`,
    start,
    end,
    failed: false,
    run: run(),
    ...overrides,
  };
}

function jobWith(events: TraceEvent[]): TraceJob {
  return { id: 'job', source: 'test', phases: [{ name: 'Build', kind: 'work', events }] };
}

describe('rowsOf', () => {
  it('puts two overlapping events on two rows', () => {
    const a = event('a', 0, 100);
    const b = event('b', 50, 150);
    const { row, n } = rowsOf([a, b]);
    expect(row.get(a)).toBe(0);
    expect(row.get(b)).toBe(1);
    expect(n).toBe(2);
  });

  it('shares the last of four rows when a fifth event overlaps all of them', () => {
    const events = ['a', 'b', 'c', 'd', 'e'].map((id) => event(id, 0, 100));
    const { row, n } = rowsOf(events);
    expect(row.get(events[4])).toBe(3);
    expect(n).toBe(4);
  });
});

describe('floorsOf', () => {
  it('wraps ten nodes onto a second line', () => {
    const events = Array.from({ length: 10 }, (_, k) => event(`e${k}`, k * 1000, k * 1000 + 500));
    const [floor] = floorsOf(jobWith(events));
    const lines = new Set(floor.nodes.map((n) => n.z));
    expect(floor.nodes).toHaveLength(10);
    expect(lines.size).toBe(2);
  });
});

describe('tracksOf', () => {
  it('puts the person first and the script last, with agents between by first start', () => {
    const events = [
      event('s', 0, 1, { who: 'script', run: undefined, title: 'script' }),
      event('m', 5, 6, { run: run({ agent: 'pilot' }) }),
      event('p', 9, 10, { who: 'person', run: undefined, title: 'person' }),
      event('k', 2, 3, { run: run({ agent: 'zeta' }) }),
    ];
    expect(tracksOf(events)).toEqual(['person', 'zeta', 'pilot', 'script']);
  });

  it('orders agents that start together by name', () => {
    const events = [
      event('b', 4, 5, { run: run({ agent: 'bramble' }) }),
      event('a', 4, 5, { run: run({ agent: 'alder' }) }),
    ];
    expect(tracksOf(events)).toEqual(['alder', 'bramble']);
  });
});

describe('toneOf and isProblem', () => {
  it('shows a failed step as fail whatever its tone', () => {
    const step: TraceStep = {
      kind: 'tool',
      name: 'edit_file',
      failed: true,
      start: 0,
      end: 1,
      tone: 'edit',
      cut: false,
    };
    expect(toneOf(step)).toBe('fail');
    expect(toneOf({ ...step, failed: false })).toBe('edit');
  });

  it('flags a changes verdict and a high finding, but not a clean run', () => {
    const changes = event('c', 0, 1, { run: run({ verdict: 'changes' }) });
    const high = event('h', 0, 1, {
      run: run({ findings: [{ id: 'f', severity: 'high', what: 'bug' }] }),
    });
    const clean = event('ok', 0, 1, { run: run({ verdict: 'approve' }) });
    expect(isProblem(changes)).toBe(true);
    expect(isProblem(high)).toBe(true);
    expect(isProblem(clean)).toBe(false);
  });
});
