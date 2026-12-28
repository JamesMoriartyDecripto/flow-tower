import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceFinding, TracePhase, TraceRun, TraceStep } from '../src/core/trace';
import { busy, costOf, outcomes, pauses, span, summary, toneCounts } from '../src/app/trace/stats';

const MIN = 60e3;

function finding(over: Partial<TraceFinding> = {}): TraceFinding {
  return { id: 'f', severity: 'medium', what: 'x', ...over };
}

function step(over: Partial<TraceStep> = {}): TraceStep {
  return { kind: 'tool', name: 'read', failed: false, start: 0, end: 1, tone: 'read', cut: false, ...over };
}

function run(over: Partial<TraceRun> = {}): TraceRun {
  return { agent: 'coder', calls: 0, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...over };
}

function event(id: string, start: number, end: number, over: Partial<TraceEvent> = {}): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title: `title ${id}`, start, end, failed: false, ...over };
}

function runEvent(id: string, start: number, end: number, r: Partial<TraceRun> = {}, over: Partial<TraceEvent> = {}): TraceEvent {
  return event(id, start, end, { run: run(r), ...over });
}

function phase(name: string, events: TraceEvent[]): TracePhase {
  return { name, kind: 'work', events };
}

describe('busy and span', () => {
  it('counts parallel runs once', () => {
    const events = [event('a', 0, 10 * MIN), event('b', 5 * MIN, 12 * MIN)];
    expect(busy(events)).toBe(12 * MIN);
    expect(span(events)).toBe(12 * MIN);
  });

  it('gives zero for no events', () => {
    expect(busy([])).toBe(0);
    expect(span([])).toBe(0);
  });
});

describe('pauses', () => {
  it('gives no pause while events overlap', () => {
    expect(pauses([event('a', 0, 10), event('b', 5, 12)])).toEqual([]);
  });

  it('lists each stretch with nothing recorded, with the events either side', () => {
    const a = event('a', 0, 2 * MIN);
    const b = event('b', 5 * MIN, 6 * MIN);
    const c = event('c', 9 * MIN, 10 * MIN);
    expect(pauses([c, a, b])).toEqual([
      { start: 2 * MIN, end: 5 * MIN, after: a, before: b },
      { start: 6 * MIN, end: 9 * MIN, after: b, before: c },
    ]);
  });

  it('takes a run as the event before a pause when another event ends at the same time', () => {
    const run = runEvent('r', 0, 2 * MIN);
    const plain = event('p', MIN, 2 * MIN);
    const later = event('l', 4 * MIN, 5 * MIN);
    expect(pauses([plain, run, later])).toEqual([{ start: 2 * MIN, end: 4 * MIN, after: run, before: later }]);
  });
});

describe('costOf', () => {
  it('sums known run costs', () => {
    const events = [runEvent('a', 0, 1, { cost: 0.5 }), runEvent('b', 1, 2, { cost: 0.25 })];
    expect(costOf(events)).toEqual({ known: 0.75, unknown: 0 });
  });

  it('counts the runs with no cost apart from the known sum', () => {
    const events = [runEvent('a', 0, 1, { cost: 0.5 }), runEvent('b', 1, 2)];
    expect(costOf(events)).toEqual({ known: 0.5, unknown: 1 });
  });

  it('has no known cost when no run records one', () => {
    expect(costOf([runEvent('a', 0, 1), runEvent('b', 1, 2)])).toEqual({ known: undefined, unknown: 2 });
  });

  it('is zero when there are no runs', () => {
    expect(costOf([])).toEqual({ known: 0, unknown: 0 });
  });
});

describe('toneCounts', () => {
  it('counts a failed tool step as fail, not its tone', () => {
    const events = [runEvent('a', 0, 1, { steps: [step({ tone: 'edit' }), step({ tone: 'check', failed: true }), step({ kind: 'call' })] })];
    expect(toneCounts(events)).toEqual({ read: 0, edit: 1, check: 0, fail: 1 });
  });
});

describe('outcomes', () => {
  it('counts findings by outcome, with missing outcomes as unknown', () => {
    const events = [
      runEvent('a', 0, 1, {
        findings: [finding({ outcome: 'fixed' }), finding({ outcome: 'dropped' }), finding({})],
      }),
      runEvent('b', 1, 2, { findings: [finding({ outcome: 'postponed' })] }),
    ];
    expect(outcomes(events)).toEqual({ fixed: 1, dropped: 1, postponed: 1, unknown: 1 });
  });
});

describe('summary', () => {
  const events = [
    runEvent('a', 0, MIN, { verdict: 'changes', findings: [finding({ outcome: 'fixed' }), finding({ outcome: 'fixed' }), finding({ outcome: 'dropped' })] }, { title: 'write', phase: 0 }),
    runEvent('b', MIN, 2 * MIN, { verdict: 'approve', findings: [finding({})] }, { title: 'review' }),
  ];

  it('ends with no outcome sentence when no objection exists', () => {
    const bare = [runEvent('a', 0, MIN, {}, { title: 'write' })];
    const job = { id: 'j', source: 's', phases: [phase('build', bare)] };
    expect(summary(job).at(-1)).toBe('It ends with “write”.');
  });

  it('says how the objections ended, counting unrecorded ones', () => {
    const job = { id: 'j', source: 's', phases: [phase('build', events)] };
    expect(summary(job).at(-1)).toBe('Of 4 objections, 2 were fixed, 1 dropped, 1 has no recorded outcome.');
  });

  it('takes the last word and the ending from the event that ends last, not the one that starts last', () => {
    const long = runEvent('long', 0, 10 * MIN, { agent: 'coder', verdict: 'approve' }, { title: 'long run' });
    const short = runEvent('short', MIN, 2 * MIN, { agent: 'coder', verdict: 'changes' }, { title: 'short run' });
    const job = { id: 'j', source: 's', phases: [phase('build', [long, short])] };
    const lines = summary(job);
    expect(lines).toContain('Last word: coder approved.');
    expect(lines.at(-1)).toBe('It ends with “long run”.');
  });

  it('uses singular for one objection', () => {
    const one = [runEvent('a', 0, MIN, { findings: [finding({ outcome: 'postponed' })] }, { title: 'write' })];
    const job = { id: 'j', source: 's', phases: [phase('build', one)] };
    expect(summary(job).at(-1)).toBe('Of 1 objection, 1 postponed.');
  });
});
