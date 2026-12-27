import { describe, expect, it } from 'vitest';
import { axis } from '../src/app/trace/time';

const MIN = 60e3;
const twoBurstsWithHalfHourIdle = [
  { start: 0, end: MIN },
  { start: 30 * MIN, end: 31 * MIN },
];

describe('time axis', () => {
  it('maps times to 0..1 and back, inside the events', () => {
    const a = axis(twoBurstsWithHalfHourIdle, true);
    expect(a.x(0)).toBe(0);
    expect(a.x(31 * MIN)).toBe(1);
    expect(a.t(a.x(30 * MIN + 15e3))).toBeCloseTo(30 * MIN + 15e3);
    expect(a.t(a.x(20e3))).toBeCloseTo(20e3);
  });

  it('shrinks an idle gap over 10 minutes to a short labelled gap when compressed', () => {
    const a = axis(twoBurstsWithHalfHourIdle, true);
    expect(a.gaps).toHaveLength(1);
    expect(a.gaps[0].x0).toBeCloseTo(60 / 160);
    expect(a.gaps[0].x1 - a.gaps[0].x0).toBeCloseTo(40 / 160);
  });

  it('keeps the idle gap to scale when not compressed', () => {
    const a = axis(twoBurstsWithHalfHourIdle, false);
    expect(a.gaps).toHaveLength(1);
    expect(a.gaps[0].x1 - a.gaps[0].x0).toBeGreaterThan(0.9);
    expect(a.t(a.x(30 * MIN + 15e3))).toBeCloseTo(30 * MIN + 15e3);
  });

  it('handles one event: x runs from 0 to 1 across it and has no gaps', () => {
    const a = axis([{ start: 1000, end: 5000 }], true);
    expect(a.gaps).toEqual([]);
    expect(a.x(1000)).toBe(0);
    expect(a.x(3000)).toBe(0.5);
    expect(a.x(5000)).toBe(1);
    expect(a.t(0.5)).toBe(3000);
  });

  it('handles no events: x is 0 and nothing throws', () => {
    const a = axis([], true);
    expect(a.gaps).toEqual([]);
    expect(a.x(123)).toBe(0);
    expect(() => a.t(0.5)).not.toThrow();
  });
});
