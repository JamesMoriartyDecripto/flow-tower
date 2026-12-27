import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceRun, TraceStep } from '../src/core/trace';
import { errorsUpTo, feedAt, feedLines, linesUpTo, nextError, type FeedLine } from '../src/app/trace/feedModel';
import { runningAt } from '../src/app/trace/feedNow';

function step(over: Partial<TraceStep> & Pick<TraceStep, 'kind' | 'name' | 'start' | 'end'>): TraceStep {
  return { failed: false, tone: 'read', cut: false, ...over };
}

function run(over: Partial<TraceRun> = {}): TraceRun {
  return { agent: 'coder', calls: 0, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...over };
}

function event(over: Partial<TraceEvent> & Pick<TraceEvent, 'id' | 'start' | 'end'>): TraceEvent {
  return { phase: 0, who: 'script', kind: 'check', title: `title ${over.id}`, failed: false, ...over };
}

describe('feedLines', () => {
  it('orders lines by time, then event id, then step', () => {
    const a = event({ id: 'b', start: 0, end: 10, run: run({ steps: [step({ kind: 'tool', name: 'Edit', start: 1, end: 5 })] }) });
    const b = event({ id: 'a', start: 0, end: 5 });
    const lines = feedLines([a, b]);
    expect(lines.map((l) => `${l.at}:${l.event}`)).toEqual(['0:b', '5:a', '5:b', '10:b']);
  });

  it('shows a failed tool and a failed run as errors, and a failed call alone', () => {
    const e = event({
      id: 'r',
      start: 0,
      end: 9,
      failed: true,
      run: run({
        outcome: 'tests red',
        steps: [
          step({ kind: 'tool', name: 'Bash', target: 'npm test', start: 1, end: 4, failed: true }),
          step({ kind: 'call', name: 'model', start: 4, end: 6 }),
          step({ kind: 'call', name: 'model', start: 6, end: 8, failed: true }),
        ],
      }),
    });
    const lines = feedLines([e]);
    expect(lines.map((l) => [l.tone, l.what])).toEqual([
      ['run', 'title r'],
      ['error', 'Bash npm test'],
      ['error', 'model'],
      ['error', 'tests red'],
    ]);
    expect(lines[1].step).toBe(0);
  });

  it('gives a rebuilt run no step lines and counts its calls in the end line', () => {
    const e = event({
      id: 'r',
      start: 0,
      end: 9,
      run: run({ rebuilt: true, calls: 7, steps: [step({ kind: 'tool', name: 'Edit', start: 1, end: 5 })] }),
    });
    const lines = feedLines([e]);
    expect(lines.map((l) => l.tone)).toEqual(['run', 'done']);
    expect(lines[1].what).toBe('title r · 7 calls, without their times');
  });

  it('gives an event without a run one line at its end, marked error when it failed', () => {
    const ok = feedLines([event({ id: 'x', start: 0, end: 3 })]);
    const bad = feedLines([event({ id: 'y', start: 0, end: 3, failed: true })]);
    expect(ok).toEqual([expect.objectContaining({ at: 3, tone: 'info', event: 'x', count: 1 })]);
    expect(bad).toEqual([expect.objectContaining({ at: 3, tone: 'error', event: 'y' })]);
  });
});

describe('linesUpTo', () => {
  const lines = feedLines([event({ id: 'x', start: 10, end: 20 }), event({ id: 'y', start: 30, end: 40 })]);

  it('counts the lines at or before t, before the first and after the last', () => {
    expect(linesUpTo(lines, 5)).toBe(0);
    expect(linesUpTo(lines, 20)).toBe(1);
    expect(linesUpTo(lines, 25)).toBe(1);
    expect(linesUpTo(lines, 1000)).toBe(2);
  });
});

describe('feedAt', () => {
  const failedRun = event({
    id: 'r',
    start: 0,
    end: 50,
    failed: true,
    run: run({
      steps: [
        step({ kind: 'tool', name: 'Edit', start: 1, end: 2 }),
        step({ kind: 'call', name: 'model', start: 2, end: 3, failed: true }),
      ],
    }),
  });
  const lines = feedLines([failedRun]);

  it('returns the newest first up to t', () => {
    expect(feedAt(lines, 2, 'all').map((l) => l.what)).toEqual(['Edit', 'title r']);
  });

  it('filters to lines with a step, or to errors', () => {
    expect(feedAt(lines, 60, 'calls').map((l) => l.what)).toEqual(['model', 'Edit']);
    expect(feedAt(lines, 60, 'errors').map((l) => l.what)).toEqual(['title r', 'model']);
  });

  it('folds neighbours with the same event, text and tone into one line keeping the newest', () => {
    const same = [1, 2, 3].map((at) => ({ id: `s${at}`, at, tone: 'done' as const, who: 'w', what: 'Read', event: 'e', step: at, count: 1 }));
    const folded = feedAt(same, 3, 'all');
    expect(folded).toEqual([expect.objectContaining({ id: 's3', count: 3 })]);
  });

  it('stops at the limit', () => {
    const many = Array.from({ length: 10 }, (_, at) => ({ id: `m${at}`, at, tone: 'info' as const, who: 'w', what: `n${at}`, event: `e${at}`, count: 1 }));
    expect(feedAt(many, 9, 'all', 3).map((l) => l.what)).toEqual(['n9', 'n8', 'n7']);
  });

  it('returns nothing before the first line', () => {
    expect(feedAt(lines, -1, 'all')).toEqual([]);
  });

  it('reads far fewer than all lines of a long feed', () => {
    const big: FeedLine[] = Array.from({ length: 50_000 }, (_, at) => ({ id: `b${at}`, at, tone: 'info', who: 'w', what: `n${at}`, event: `e${at}`, count: 1 }));
    let reads = 0;
    const counted = new Proxy(big, {
      get(target, key, receiver) {
        if (typeof key === 'string' && /^\d+$/.test(key)) reads++;
        return Reflect.get(target, key, receiver);
      },
    });
    expect(feedAt(counted, 49_999, 'all')).toHaveLength(150);
    expect(reads).toBeLessThan(1000);
  });
});

describe('nextError and errorsUpTo', () => {
  const lines = feedLines([
    event({ id: 'a', start: 0, end: 5, failed: true }),
    event({ id: 'b', start: 0, end: 10, failed: true }),
  ]);

  it('finds the first error after a, up to and including b', () => {
    expect(nextError(lines, 4, 5)?.event).toBe('a');
    expect(nextError(lines, 5, 10)?.event).toBe('b');
  });

  it('finds nothing when the error is at a or after b', () => {
    expect(nextError(lines, 5, 9)).toBeUndefined();
    expect(nextError(lines, 10, 20)).toBeUndefined();
  });

  it('counts the errors before, between and after', () => {
    expect(errorsUpTo(lines, 1)).toBe(0);
    expect(errorsUpTo(lines, 7)).toBe(1);
    expect(errorsUpTo(lines, 20)).toBe(2);
  });
});

describe('runningAt', () => {
  it('lists two runs at the same time by start, with the calls and cost so far', () => {
    const late = event({
      id: 'late',
      start: 2,
      end: 20,
      run: run({
        agent: 'reviewer',
        model: 'big',
        steps: [
          step({ kind: 'call', name: 'model', start: 3, end: 6, cost: 0.5 }),
          step({ kind: 'call', name: 'model', start: 6, end: 8, cost: 0.25 }),
          step({ kind: 'call', name: 'model', start: 8, end: 12, cost: 1 }),
        ],
      }),
    });
    const early = event({
      id: 'early',
      start: 0,
      end: 20,
      run: run({ agent: 'coder', steps: [step({ kind: 'call', name: 'model', start: 1, end: 4 })] }),
    });
    const working = runningAt([late, early], 9);
    expect(working.map((w) => w.event)).toEqual(['early', 'late']);
    expect(working[1]).toEqual(expect.objectContaining({ agent: 'reviewer', model: 'big', calls: 2, cost: 0.75 }));
    expect(working[1].now?.start).toBe(8);
    expect(working[0].cost).toBeUndefined();
  });

  it('leaves calls and cost undefined for a rebuilt run', () => {
    const rebuilt = event({
      id: 'r',
      start: 0,
      end: 10,
      run: run({ rebuilt: true, calls: 7, steps: [step({ kind: 'tool', name: 'Edit', start: 1, end: 3 })] }),
    });
    const [working] = runningAt([rebuilt], 2);
    expect(working.now?.name).toBe('Edit');
    expect(working.calls).toBeUndefined();
    expect(working.cost).toBeUndefined();
  });

  it('is empty when nobody is at work', () => {
    expect(runningAt([event({ id: 'x', start: 0, end: 5, run: run() })], 9)).toEqual([]);
  });
});
