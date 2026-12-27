import { describe, expect, it } from 'vitest';
import { filtersText, headAfter, lineAt, REPLAY_MS } from '../src/app/trace/replay';

describe('replay timing', () => {
  it('crosses the whole range in about 30 seconds at speed 1', () => {
    expect(headAfter(1, [[0, 1]], REPLAY_MS / 2, 1)).toBe(0.5);
    expect(headAfter(1, [[0, 1]], REPLAY_MS, 1)).toBe(1);
  });

  it('stops at the range end, however long the replay runs', () => {
    expect(headAfter(1, [[0.2, 0.6]], 10 * REPLAY_MS, 4)).toBe(0.6);
  });

  it('crosses a narrowed range in the same time, and double speed in half of it', () => {
    expect(headAfter(1, [[0.2, 0.6]], REPLAY_MS, 1)).toBe(0.6);
    expect(headAfter(1, [[0.2, 0.6]], REPLAY_MS / 2, 2)).toBe(0.6);
    expect(headAfter(1, [[0.2, 0.6]], REPLAY_MS / 4, 1)).toBeCloseTo(0.3);
  });

  it('starts at the range start when the head is outside the range', () => {
    expect(headAfter(0.9, [[0.2, 0.6]], 0, 1)).toBe(0.2);
    expect(headAfter(0.6, [[0.2, 0.6]], 0, 1)).toBe(0.2);
  });

  it('resumes from the head when it is inside the range', () => {
    expect(headAfter(0.3, [[0.2, 0.6]], REPLAY_MS / 10, 1)).toBeCloseTo(0.34);
  });
});

describe('headAfter across spans', () => {
  const spans: [number, number][] = [
    [0, 0.2],
    [0.5, 0.6],
  ];

  it('moves through one span at the pace of its length', () => {
    expect(headAfter(0, spans, (REPLAY_MS / 2) * 0.2 / 0.3, 1)).toBeCloseTo(0.1);
  });

  it('jumps from the end of one span to the start of the next', () => {
    expect(headAfter(0, spans, REPLAY_MS * (0.2 / 0.3), 1)).toBeCloseTo(0.5);
    expect(headAfter(0, spans, REPLAY_MS * (0.25 / 0.3), 1)).toBeCloseTo(0.55);
  });

  it('stops at the end of the last span', () => {
    expect(headAfter(0, spans, 10 * REPLAY_MS, 1)).toBe(0.6);
  });

  it('starts over at the first span after the end', () => {
    expect(headAfter(0.6, spans, 0, 1)).toBe(0);
  });

  it('starts from from when from sits in a span and the head does not', () => {
    expect(headAfter(0.9, spans, 0, 1, { from: 0.55 })).toBe(0.55);
  });

  it('starts from the first span when from sits outside every span', () => {
    expect(headAfter(0.9, spans, 0, 1, { from: 0.3 })).toBe(0);
  });
});

describe('lineAt', () => {
  const spans: [number, number][] = [
    [0.1, 0.2],
    [0.5, 0.6],
  ];

  it('stands at the head while it is under 1', () => {
    expect(lineAt(0.55, spans, 0.1)).toBe(0.55);
  });

  it('stands at from when the head is at the end and from is set', () => {
    expect(lineAt(1, spans, 0.5)).toBe(0.5);
  });

  it('stands at the first span start when the head is at the end and from is not set', () => {
    expect(lineAt(1, spans, undefined)).toBe(0.1);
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
