import { describe, expect, it } from 'vitest';
import type { TraceEvent } from '../src/core/trace';
import { laneRows, placed, ticks } from '../src/app/trace/barModel';
import { axis } from '../src/app/trace/time';
import { TONE } from '../src/app/trace/tones';

const MIN = 60e3;

function ev(id: string, who: TraceEvent['who'], start: number, end: number): TraceEvent {
  return { id, phase: 0, who, kind: 'step', title: id, start, end, failed: false };
}

describe('bar tones', () => {
  it('colours every mark through a CSS variable', () => {
    for (const mark of ['read', 'edit', 'check', 'fail', 'high', 'medium', 'low', 'measure'] as const) {
      expect(TONE[mark]).toMatch(/^var\(--[a-z-]+\)$/);
    }
  });
});

describe('ticks', () => {
  it('puts round-minute ticks across a plain axis', () => {
    const ts = ticks(axis([{ start: 0, end: 10 * MIN }], true), [0, 1]);
    expect(ts.map((t) => t.t)).toEqual([0, 2 * MIN, 4 * MIN, 6 * MIN, 8 * MIN]);
    expect(ts[1].x).toBeCloseTo(0.2);
  });

  it('places ticks inside the visible part as shares of that part', () => {
    const ts = ticks(axis([{ start: 0, end: 10 * MIN }], true), [0.5, 1]);
    expect(ts.map((t) => t.t)).toEqual([5 * MIN, 6 * MIN, 7 * MIN, 8 * MIN, 9 * MIN]);
    expect(ts[0].x).toBeCloseTo(0);
    expect(ts[2].x).toBeCloseTo(0.4);
  });

  it('puts no tick inside a compressed gap', () => {
    const ts = ticks(axis([{ start: 0, end: MIN }, { start: 30 * MIN, end: 31 * MIN }], true), [0, 1]);
    expect(ts.map((t) => t.t)).toEqual([0, MIN, 30 * MIN]);
  });

  it('skips a tick closer than 6% of the width to the one before', () => {
    const events = [
      { start: 0, end: 10 * MIN },
      { start: 70 * MIN, end: 80 * MIN },
    ];
    const ts = ticks(axis(events, true), [0, 1]);
    expect(ts.map((t) => t.t)).toEqual([0, 5 * MIN, 10 * MIN, 75 * MIN]);
  });
});

describe('placed', () => {
  const plain = axis([{ start: 0, end: 10 * MIN }], false);

  it('gives left and width as shares of the visible part', () => {
    const p = placed(plain, [0.5, 1], 6 * MIN, 8 * MIN);
    expect(p?.left).toBeCloseTo(0.2);
    expect(p?.width).toBeCloseTo(0.4);
  });

  it('is undefined for a span outside the visible part', () => {
    expect(placed(plain, [0.5, 1], 0, 2 * MIN)).toBeUndefined();
  });
});

describe('laneRows', () => {
  it('gives each track its own rows, overlapping events on separate rows', () => {
    const person1 = ev('p1', 'person', 0, MIN);
    const person2 = ev('p2', 'person', MIN / 2, 3 * MIN);
    const script = ev('s1', 'script', 0, 2 * MIN);
    const lanes = laneRows([person1, person2, script], ['person', 'script']);
    expect(lanes.map((l) => l.track)).toEqual(['person', 'script']);
    expect(lanes[0].n).toBe(2);
    expect(lanes[0].row.get(person2)).toBe(1);
    expect(lanes[1].n).toBe(1);
  });
});
