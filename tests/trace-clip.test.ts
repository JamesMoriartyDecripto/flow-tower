import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceJob } from '../src/core/trace';
import { replayMs, spansIn, spansOf } from '../src/app/trace/clip';
import { REPLAY_MS } from '../src/app/trace/replay';

const event = (id: string, start: number, end: number): TraceEvent => ({
  id,
  phase: 0,
  who: 'model',
  kind: 'step',
  title: id,
  start,
  end,
  failed: false,
});

const job: TraceJob = {
  id: 'job',
  source: 'test',
  phases: [
    {
      name: 'work',
      kind: 'work',
      events: [
        event('first', 0, 100),
        event('second', 200, 300),
        event('third', 250, 400),
        event('instant', 400, 400),
        event('last', 900, 1000),
      ],
    },
  ],
};

function expectSpan([a, b]: [number, number], [from, to]: [number, number]) {
  expect(a).toBeCloseTo(from);
  expect(b).toBeCloseTo(to);
}

describe('spansOf', () => {
  it('covers one event by its stretch of the axis', () => {
    const spans = spansOf(job, ['first']);
    expect(spans).toHaveLength(1);
    expectSpan(spans[0], [0, 0.1]);
  });

  it('keeps two events apart as two spans, in order', () => {
    const spans = spansOf(job, ['last', 'first']);
    expect(spans).toHaveLength(2);
    expectSpan(spans[0], [0, 0.1]);
    expectSpan(spans[1], [0.9, 1]);
  });

  it('merges two events that overlap into one span', () => {
    const spans = spansOf(job, ['second', 'third']);
    expect(spans).toHaveLength(1);
    expectSpan(spans[0], [0.2, 0.4]);
  });

  it('widens an event with no length to a stretch of 0.001', () => {
    const spans = spansOf(job, ['instant']);
    expect(spans).toHaveLength(1);
    expectSpan(spans[0], [0.4, 0.401]);
  });

  it('covers the last event of the job up to the end of the axis', () => {
    const spans = spansOf(job, ['last']);
    expect(spans).toHaveLength(1);
    expectSpan(spans[0], [0.9, 1]);
  });

  it('skips an id the job does not hold, and gives nothing for no event', () => {
    expect(spansOf(job, ['missing'])).toEqual([]);
    expect(spansOf(job, [])).toEqual([]);
  });
});

describe('spansIn', () => {
  it('cuts spans to the range and drops those outside it', () => {
    const spans = spansIn(
      [
        [0, 0.1],
        [0.2, 0.4],
        [0.9, 1],
      ],
      [0.15, 0.95],
    );
    expect(spans).toHaveLength(2);
    expectSpan(spans[0], [0.2, 0.4]);
    expectSpan(spans[1], [0.9, 0.95]);
  });
});

describe('replayMs', () => {
  it('lasts the whole range for no event', () => {
    expect(replayMs(0)).toBe(REPLAY_MS);
  });

  it('lasts at least six seconds for one event', () => {
    expect(replayMs(1)).toBe(6e3);
  });

  it('lasts three seconds for each event', () => {
    expect(replayMs(5)).toBe(15e3);
  });

  it('lasts at most the whole range', () => {
    expect(replayMs(100)).toBe(REPLAY_MS);
  });
});
