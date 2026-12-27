import { describe, expect, it, vi } from 'vitest';
import type { TraceEvent } from '../src/core/trace';
import { clearGaps, laneRows, placed, ticks } from '../src/app/trace/barModel';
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
    const ts = ticks(axis([{ start: 0, end: 10 * MIN }]), [0, 1]);
    expect(ts.map((t) => t.t)).toEqual([0, 2 * MIN, 4 * MIN, 6 * MIN, 8 * MIN]);
    expect(ts[1].x).toBeCloseTo(0.2);
  });

  it('places ticks inside the visible part as shares of that part', () => {
    const ts = ticks(axis([{ start: 0, end: 10 * MIN }]), [0.5, 1]);
    expect(ts.map((t) => t.t)).toEqual([5 * MIN, 6 * MIN, 7 * MIN, 8 * MIN, 9 * MIN]);
    expect(ts[0].x).toBeCloseTo(0);
    expect(ts[2].x).toBeCloseTo(0.4);
  });

  it('puts no tick inside a compressed gap', () => {
    const ts = ticks(axis([{ start: 0, end: MIN }, { start: 30 * MIN, end: 31 * MIN }]), [0, 1]);
    expect(ts.map((t) => t.t)).toEqual([0, MIN, 30 * MIN]);
  });

  it('jumps over a 100 year pause with few axis calls, keeping the ticks on both sides', () => {
    const YEAR = 365 * 24 * 36e5;
    const base = axis([{ start: 0, end: MIN }, { start: 100 * YEAR, end: 100 * YEAR + MIN }]);
    const x = vi.fn(base.x);
    const ts = ticks({ ...base, x }, [0, 1]);
    expect(x.mock.calls.length).toBeLessThan(1000);
    expect(ts.map((t) => t.t)).toEqual([0, MIN, 100 * YEAR]);
  });

  it('skips a tick closer than 6% of the width to the one before', () => {
    const events = [
      { start: 0, end: 10 * MIN },
      { start: 70 * MIN, end: 80 * MIN },
    ];
    const ts = ticks(axis(events), [0, 1]);
    expect(ts.map((t) => t.t)).toEqual([0, 5 * MIN, 10 * MIN, 75 * MIN]);
  });
});

describe('placed', () => {
  const plain = axis([{ start: 0, end: 10 * MIN }]);

  it('gives left and width as shares of the visible part', () => {
    const p = placed(plain, [0.5, 1], 6 * MIN, 8 * MIN);
    expect(p?.left).toBeCloseTo(0.2);
    expect(p?.width).toBeCloseTo(0.4);
  });

  it('is undefined for a span outside the visible part', () => {
    expect(placed(plain, [0.5, 1], 0, 2 * MIN)).toBeUndefined();
  });
});

describe('clearGaps', () => {
  const clip = 1000;
  const label = 90;
  const min = 56;

  it('drops a gap that starts before the visible part, keeps one that starts inside it', () => {
    const before = { left: -0.1, width: 0.3 };
    const inside = { left: 0.2, width: 0.2 };
    expect(clearGaps([before, inside], [], clip, label, min)).toEqual([inside]);
  });

  it('drops a gap too narrow for its label, keeps one wider than the minimum', () => {
    const narrow = { left: 0.1, width: 0.05 };
    const wide = { left: 0.1, width: 0.1 };
    expect(clearGaps([narrow, wide], [], clip, label, min)).toEqual([wide]);
  });

  it('drops a gap whose label would run over a shown tick label, keeps one clear of it', () => {
    const tick = [{ t: 0, x: 0.5 }];
    const over = { left: 0.45, width: 0.2 };
    const clear = { left: 0.6, width: 0.2 };
    expect(clearGaps([over, clear], tick, clip, label, min)).toEqual([clear]);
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

  it('keeps the order of the tracks it is given', () => {
    const person = ev('p1', 'person', 0, MIN);
    const script = ev('s1', 'script', 0, MIN);
    const lanes = laneRows([person, script], ['script', 'person']);
    expect(lanes.map((l) => l.track)).toEqual(['script', 'person']);
  });

  it('puts events that follow each other on one row', () => {
    const first = ev('p1', 'person', 0, MIN);
    const second = ev('p2', 'person', MIN, 2 * MIN);
    const lanes = laneRows([first, second], ['person']);
    expect(lanes[0].n).toBe(1);
    expect(lanes[0].row.get(first)).toBe(0);
    expect(lanes[0].row.get(second)).toBe(0);
  });
});
