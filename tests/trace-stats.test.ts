import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceFinding, TracePhase, TraceRun, TraceStep } from '../src/core/trace';
import { busy, costOf, outcomes, remarks, span, summary, toneCounts } from '../src/app/trace/stats';

const MIN = 60e3;

function finding(over: Partial<TraceFinding> = {}): TraceFinding {
  return { id: 'f', severity: 'medium', what: 'x', ...over };
}

function step(over: Partial<TraceStep> = {}): TraceStep {
  return { kind: 'tool', name: 'read', failed: false, start: 0, end: 1, tone: 'read', untimed: false, cut: false, ...over };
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

describe('remarks', () => {
  it('returns nothing for an empty list', () => {
    expect(remarks([])).toEqual([]);
  });

  it('returns nothing for one event with a known cost and no problems', () => {
    expect(remarks([phase('build', [runEvent('a', 0, MIN, { cost: 0.01 })])])).toEqual([]);
  });

  it('warns that the total is a minimum when one run has an unknown cost, singular', () => {
    const events = [runEvent('a', 0, MIN, { cost: 0.5 }), runEvent('b', MIN, 2 * MIN)];
    const out = remarks([phase('build', events)]);
    expect(out[0].text).toBe('1 run has an unknown cost: the total is a minimum.');
    expect(out[0].events.map((e) => e.id)).toEqual(['b']);
  });

  it('warns in the plural when several runs have unknown costs', () => {
    const events = [runEvent('a', 0, MIN), runEvent('b', MIN, 2 * MIN), runEvent('c', 2 * MIN, 3 * MIN, { cost: 1 })];
    expect(remarks([phase('build', events)])[0].text).toBe('2 runs have an unknown cost: the total is a minimum.');
  });

  it('warns about unknown costs and never reports a zero total as a share when all costs are unknown', () => {
    const events = [runEvent('a', 0, MIN), runEvent('b', MIN, 2 * MIN)];
    const texts = remarks([phase('build', events)]).map((r) => r.text);
    expect(texts).toEqual(['2 runs have an unknown cost: the total is a minimum.']);
  });

  it('flags a phase taking 30 percent of the cost, and stays silent just below it', () => {
    const at = [0.3, 0.25, 0.25, 0.2].map((c, i) => phase(`p${i}`, [runEvent(`r${i}`, i * MIN, (i + 1) * MIN, { cost: c })]));
    expect(remarks(at).map((r) => r.text)).toContain('p0 took 30% of the model cost ($0.300 of $1.000).');
    const below = [0.29, 0.25, 0.25, 0.21].map((c, i) => phase(`p${i}`, [runEvent(`r${i}`, i * MIN, (i + 1) * MIN, { cost: c })]));
    expect(remarks(below).some((r) => r.text.includes('of the model cost'))).toBe(false);
  });

  it('does not divide by a zero total cost', () => {
    const events = [runEvent('a', 0, MIN, { cost: 0 }), runEvent('b', MIN, 2 * MIN, { cost: 0 })];
    const texts = remarks([phase('a', [events[0]]), phase('b', [events[1]])]).map((r) => r.text);
    expect(texts.some((t) => t.includes('NaN') || t.includes('Infinity'))).toBe(false);
  });

  it('names the costliest run when there are more than four runs, and stays silent with four', () => {
    const five = [0.1, 0.1, 0.1, 0.1, 0.2].map((c, i) => runEvent(`r${i}`, i * MIN, (i + 1) * MIN, { cost: c }, { title: `r${i}` }));
    const hit = remarks([phase('build', five)]).find((r) => r.text.startsWith('One run cost'));
    expect(hit?.text).toBe('One run cost $0.200, 33% of the total: r4.');
    const four = five.slice(0, 4);
    expect(remarks([phase('build', four)]).some((r) => r.text.startsWith('One run cost'))).toBe(false);
  });

  it('says nothing about objections when no phase has any', () => {
    const events = [runEvent('a', 0, MIN, { verdict: 'approve' }), runEvent('b', MIN, 2 * MIN, { verdict: 'approve' })];
    const texts = remarks([phase('a', [events[0]]), phase('b', [events[1]])]).map((r) => r.text);
    expect(texts.some((t) => t.startsWith('Objections went from'))).toBe(false);
  });

  it('reports objections falling from two to none', () => {
    const events = [runEvent('a', 0, MIN, { verdict: 'changes', findings: [finding(), finding()] }), runEvent('b', MIN, 2 * MIN, { verdict: 'approve' })];
    const texts = remarks([phase('a', [events[0]]), phase('b', [events[1]])]).map((r) => r.text);
    expect(texts).toContain('Objections went from 2 in a to 0 in b.');
  });

  it('says singular for one review that found high-severity objections', () => {
    const events = [runEvent('a', 0, MIN, { findings: [finding({ severity: 'high' })] })];
    expect(remarks([phase('build', events)]).map((r) => r.text)).toContain('1 high-severity objection, in 1 review.');
  });

  it('says plural for several high-severity objections in several reviews', () => {
    const events = [
      runEvent('a', 0, MIN, { findings: [finding({ severity: 'high' }), finding({ severity: 'high' })] }),
      runEvent('b', MIN, 2 * MIN, { findings: [finding({ severity: 'high' })] }),
    ];
    expect(remarks([phase('build', events)]).map((r) => r.text)).toContain('3 high-severity objections, in 2 reviews.');
  });

  it('reports a run that did not finish', () => {
    const events = [runEvent('a', 0, MIN, {}, { failed: true }), runEvent('b', MIN, 2 * MIN)];
    expect(remarks([phase('build', events)]).map((r) => r.text)).toContain('1 of 2 runs did not finish.');
  });

  it('flags a file touched by three runs and stays silent at two', () => {
    const three = [0, 1, 2].map((i) => runEvent(`r${i}`, i * MIN, (i + 1) * MIN, { files: ['a.ts'] }));
    expect(remarks([phase('build', three)]).map((r) => r.text)).toContain('a.ts was touched by 3 runs, more than any other file.');
    const two = three.slice(0, 2);
    expect(remarks([phase('build', two)]).some((r) => r.text.includes('was touched'))).toBe(false);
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
