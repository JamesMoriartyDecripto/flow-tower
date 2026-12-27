import { describe, expect, it } from 'vitest';
import { filtersText, headAfter, REPLAY_MS } from '../src/app/trace/replay';

describe('replay timing', () => {
  it('crosses the whole range in about 30 seconds at speed 1', () => {
    expect(headAfter(1, [0, 1], REPLAY_MS / 2, 1)).toBe(0.5);
    expect(headAfter(1, [0, 1], REPLAY_MS, 1)).toBe(1);
  });

  it('stops at the range end, however long the replay runs', () => {
    expect(headAfter(1, [0.2, 0.6], 10 * REPLAY_MS, 4)).toBe(0.6);
  });

  it('crosses a narrowed range in the same time, and double speed in half of it', () => {
    expect(headAfter(1, [0.2, 0.6], REPLAY_MS, 1)).toBe(0.6);
    expect(headAfter(1, [0.2, 0.6], REPLAY_MS / 2, 2)).toBe(0.6);
    expect(headAfter(1, [0.2, 0.6], REPLAY_MS / 4, 1)).toBeCloseTo(0.3);
  });

  it('starts at the range start when the head is outside the range', () => {
    expect(headAfter(0.9, [0.2, 0.6], 0, 1)).toBe(0.2);
    expect(headAfter(0.6, [0.2, 0.6], 0, 1)).toBe(0.2);
  });

  it('resumes from the head when it is inside the range', () => {
    expect(headAfter(0.3, [0.2, 0.6], REPLAY_MS / 10, 1)).toBeCloseTo(0.34);
  });
});

describe('filtersText', () => {
  it('names nothing when the whole job is on screen', () => {
    expect(filtersText({ range: [0, 1], hidden: new Set(), picked: new Set(), query: '' })).toEqual([]);
  });

  it('names every filter that is on', () => {
    expect(
      filtersText({ range: [0.1, 0.5], hidden: new Set(['model']), picked: new Set(['a', 'b']), query: 'fail' }),
    ).toEqual(['time 10%–50%', 'hidden lanes: model', '2 picked events', 'search "fail"']);
  });
});
