import { describe, expect, it } from 'vitest';
import type { TraceEvent } from '../src/core/trace';
import { drawnRange, drawnStill, laneRows, layerStyle, leadPx } from '../src/app/trace/barModel';

function event(id: string, start: number, end: number): TraceEvent {
  return { id, phase: 0, who: 'script', kind: 'step', title: id, start, end, failed: false };
}

describe('laneRows over all events', () => {
  const events = [event('a', 0, 10), event('b', 5, 15), event('c', 12, 20)];
  const [lane] = laneRows(events, ['script']);

  it('gives every event a row in its lane', () => {
    for (const e of events) expect(lane.row.has(e)).toBe(true);
  });

  it('puts two events that overlap in time on different rows, and reuses a row once it is free', () => {
    const [a, b, c] = events;
    expect(lane.row.get(a)).not.toBe(lane.row.get(b));
    expect(lane.row.get(c)).toBe(lane.row.get(a));
    expect(lane.n).toBe(2);
  });
});

describe('drawnRange', () => {
  it('widens a visible part by one of its widths on each side', () => {
    const [a, b] = drawnRange([0.4, 0.5]);
    expect(a).toBeCloseTo(0.3);
    expect(b).toBeCloseTo(0.6);
  });

  it('stops at the start of the axis', () => {
    const [a, b] = drawnRange([0, 0.2]);
    expect(a).toBe(0);
    expect(b).toBeCloseTo(0.4);
  });

  it('stops at the end of the axis', () => {
    const [a, b] = drawnRange([0.8, 1]);
    expect(a).toBeCloseTo(0.6);
    expect(b).toBe(1);
  });
});

describe('drawnStill', () => {
  const drawn: [number, number] = [0.3, 0.6];

  it('keeps a range inside the drawn part that is at least a sixth of it', () => {
    expect(drawnStill(drawn, [0.4, 0.5])).toBe(true);
  });

  it('refuses a range that reaches outside the drawn part', () => {
    expect(drawnStill(drawn, [0.2, 0.5])).toBe(false);
  });

  it('keeps a range at the zoom limit of a sixth, and refuses one just past it', () => {
    expect(drawnStill(drawn, [0.4, 0.45])).toBe(true);
    expect(drawnStill(drawn, [0.4, 0.44])).toBe(false);
  });
});

describe('layerStyle', () => {
  it('sizes the layer as a share of the lane and shifts it by its own width', () => {
    const style = layerStyle([0.3, 0.6], [0.4, 0.5]);
    expect(style.width).toBeCloseTo(300);
    expect(style.x).toBeCloseTo(-33.333, 2);
  });
});

describe('leadPx', () => {
  const drawn: [number, number] = [0.3, 0.6];
  const settled: [number, number] = [0.4, 0.5];

  it('is 0 for an event that starts inside the settled range', () => {
    expect(leadPx(0.5, 1 / 3, drawn, settled, 300)).toBe(0);
  });

  it('is the pixels from the event start to the view for an event that starts before it', () => {
    expect(leadPx(1 / 6, 1 / 3, drawn, settled, 300)).toBeCloseTo(150);
  });

  it('is the whole view for an event that covers it', () => {
    expect(leadPx(0, 1, drawn, settled, 300)).toBeCloseTo(300);
  });

  it('is never more than the width of a short event that starts before the view', () => {
    expect(leadPx(0, 1 / 6, drawn, settled, 300)).toBeCloseTo(150);
  });
});

describe('a point on the axis in the lane', () => {
  const ranges: [number, number][] = [
    [0.4, 0.5],
    [0, 0.2],
    [0.9, 1],
  ];

  it.each(ranges)('lands at the same share of the lane for visible part %s-%s, placed by range or by layer', (a, b) => {
    const drawn = drawnRange([a, b]);
    const style = layerStyle(drawn, [a, b]);
    const layerLeft = (style.x / 100) * (style.width / 100);
    const layerWidth = style.width / 100;
    for (const p of [a, (a + b) / 2, b]) {
      const share = (p - a) / (b - a);
      const byLayer = layerLeft + ((p - drawn[0]) / (drawn[1] - drawn[0])) * layerWidth;
      expect(byLayer).toBeCloseTo(share, 9);
    }
  });
});
