import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceFinding, TraceRun } from '../src/core/trace';
import { callTime, costText, countOf, jobLabel, outcomeLine, phaseLine, tokens } from '../src/app/trace/words';

function finding(over: Partial<TraceFinding> = {}): TraceFinding {
  return { id: 'f', severity: 'medium', what: 'x', ...over };
}

function runEvent(id: string, cost: number | undefined, findings: TraceFinding[], failed = false): TraceEvent {
  const run: TraceRun = { agent: 'reviewer', calls: 1, rebuilt: false, inputs: [], steps: [], files: [], findings, cost };
  return { id, phase: 0, who: 'model', kind: 'run', title: id, start: 0, end: 1, failed, run };
}

describe('tokens', () => {
  it('keeps counts under a thousand whole', () => {
    expect(tokens(950)).toBe('950');
  });

  it('shows thousands with k from 1000 and rounds to the nearest', () => {
    expect(tokens(1000)).toBe('1k');
    expect(tokens(46293)).toBe('46k');
    expect(tokens(999499)).toBe('999k');
  });

  it('moves to M at 999 500 and shows one decimal', () => {
    expect(tokens(999500)).toBe('1.0M');
    expect(tokens(1200000)).toBe('1.2M');
  });
});

describe('callTime', () => {
  it('shows one decimal under ten seconds', () => {
    expect(callTime(5200)).toBe('5.2 s');
    expect(callTime(9949)).toBe('9.9 s');
  });

  it('shows zero as 0 s and anything from 1 ms to 49 ms as under 0.1 s', () => {
    expect(callTime(0)).toBe('0 s');
    expect(callTime(1)).toBe('under 0.1 s');
    expect(callTime(49)).toBe('under 0.1 s');
  });

  it('shows one decimal from 50 ms on', () => {
    expect(callTime(50)).toBe('0.1 s');
  });

  it('shows whole seconds from ten seconds to just under two minutes', () => {
    expect(callTime(9950)).toBe('10 s');
    expect(callTime(60461)).toBe('60 s');
    expect(callTime(119499)).toBe('119 s');
  });

  it('hands over to minutes from two minutes on', () => {
    expect(callTime(119999)).toBe('2 min');
    expect(callTime(120000)).toBe('2 min');
  });
});

describe('countOf', () => {
  it('uses the singular word for one', () => {
    expect(countOf(1, 'run', 'runs')).toBe('1 run');
  });

  it('uses the plural word for two or more', () => {
    expect(countOf(2, 'run', 'runs')).toBe('2 runs');
  });

  it('uses the plural word for zero', () => {
    expect(countOf(0, 'run', 'runs')).toBe('0 runs');
  });
});

describe('phaseLine', () => {
  it('joins runs, cost, objections and failed runs', () => {
    const events = [
      runEvent('a', 0.01, [finding(), finding()]),
      runEvent('b', 0.011, [finding(), finding(), finding()], true),
    ];
    expect(phaseLine(events)).toBe('2 runs · $0.0210 · 5 objections · 1 failed');
  });

  it('uses singular words for one run and one objection, and leaves out failed when none failed', () => {
    expect(phaseLine([runEvent('a', 0.01, [finding()])])).toBe('1 run · $0.0100 · 1 objection');
  });

  it('reads a phase with no runs as zero', () => {
    expect(phaseLine([])).toBe('0 runs · $0.00 · 0 objections');
  });

  it('says the cost is unknown when no run in the phase records one', () => {
    expect(phaseLine([runEvent('a', undefined, [])])).toBe('1 run · unknown · 0 objections');
  });

  it('says at least when some runs in the phase have no cost', () => {
    expect(phaseLine([runEvent('a', 0.01, []), runEvent('b', undefined, [])])).toBe('2 runs · at least $0.0100 · 0 objections');
  });
});

describe('costText', () => {
  it('prints a fully known cost as dollars', () => {
    expect(costText({ known: 1.234, unknown: 0 })).toBe('$1.23');
  });

  it('prints unknown when no run has a cost', () => {
    expect(costText({ known: undefined, unknown: 2 })).toBe('unknown');
  });

  it('prints at least when some runs have no cost', () => {
    expect(costText({ known: 0.01, unknown: 1 })).toBe('at least $0.0100');
  });
});

describe('jobLabel', () => {
  it('shows a numeric job with a hash', () => {
    expect(jobLabel({ source: 'squad', project: 'flow-tower', job: '525' })).toBe('flow-tower #525');
  });

  it('shows any other job after a middle dot', () => {
    expect(jobLabel({ source: 'squad', project: 'flow-tower', job: 'nightly' })).toBe('flow-tower · nightly');
  });

  it('names a job with no project by its source', () => {
    expect(jobLabel({ source: 'squad', project: null, job: '7' })).toBe('squad #7');
  });
});

describe('outcomeLine', () => {
  it('names a fixed objection', () => {
    expect(outcomeLine(finding({ outcome: 'fixed' }))).toBe('Fixed');
  });

  it('gives the reason of a dropped objection', () => {
    expect(outcomeLine(finding({ outcome: 'dropped', reason: 'out of scope' }))).toBe('Dropped: out of scope');
  });

  it('says so when no outcome is recorded', () => {
    expect(outcomeLine(finding())).toBe('No recorded outcome');
  });
});
