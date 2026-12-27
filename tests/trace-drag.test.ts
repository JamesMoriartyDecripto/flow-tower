import { describe, expect, it } from 'vitest';
import { MIN_SPAN, movedRange, panned, zoomed } from '../src/app/trace/barDrag';
import type { Visible } from '../src/app/trace/barModel';

/** Equal ranges up to float noise: 0.2 + 0.1 is not exactly 0.3. */
function expectRange(actual: Visible, expected: Visible) {
  expect(actual[0]).toBeCloseTo(expected[0]);
  expect(actual[1]).toBeCloseTo(expected[1]);
}

describe('dragging the start handle', () => {
  it('moves the start and keeps the end', () => {
    expectRange(movedRange([0.2, 0.6], 'start', 0.1), [0.3, 0.6]);
  });

  it('stops at the axis start', () => {
    expectRange(movedRange([0.2, 0.6], 'start', -0.5), [0, 0.6]);
  });

  it('never crosses the end, keeping the minimum span', () => {
    expectRange(movedRange([0.2, 0.6], 'start', 0.9), [0.6 - MIN_SPAN, 0.6]);
  });
});

describe('dragging the end handle', () => {
  it('moves the end and keeps the start', () => {
    expectRange(movedRange([0.2, 0.6], 'end', -0.1), [0.2, 0.5]);
  });

  it('stops at the axis end', () => {
    expectRange(movedRange([0.2, 0.6], 'end', 0.9), [0.2, 1]);
  });

  it('never crosses the start, keeping the minimum span', () => {
    expectRange(movedRange([0.2, 0.6], 'end', -0.9), [0.2, 0.2 + MIN_SPAN]);
  });
});

describe('dragging the window', () => {
  it('pans the whole range and keeps its width', () => {
    expectRange(panned([0.2, 0.6], 0.1), [0.3, 0.7]);
    expectRange(movedRange([0.2, 0.6], 'window', 0.1), [0.3, 0.7]);
  });

  it('stops at either edge of the axis without changing the width', () => {
    expectRange(panned([0.2, 0.6], 0.9), [0.6, 1]);
    expectRange(panned([0.2, 0.6], -0.9), [0, 0.4]);
  });

  it('pans a range at the minimum width without widening it', () => {
    const [a, b] = panned([0.5, 0.5 + MIN_SPAN], 0.2);
    expect(a).toBeCloseTo(0.7);
    expect(b - a).toBeCloseTo(MIN_SPAN);
  });
});

describe('zooming with the wheel', () => {
  it('zooms in when the wheel moves towards the viewer', () => {
    const [a, b] = zoomed([0.2, 0.6], 0.5, -100);
    expect(b - a).toBeLessThan(0.4);
  });

  it('keeps the point under the pointer still', () => {
    // The pointer is at 25% of the window, which spans 0.2 to 0.6, so it sits on 0.3.
    const [a, b] = zoomed([0.2, 0.6], 0.25, 100);
    expect(a + 0.25 * (b - a)).toBeCloseTo(0.3);
  });

  it('keeps the range inside the axis and above the minimum span', () => {
    expectRange(zoomed([0, 1], 0.5, 10000), [0, 1]);
    const [a, b] = zoomed([0.5, 0.5 + MIN_SPAN], 0.5, -10000);
    expect(b - a).toBeCloseTo(MIN_SPAN);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(b).toBeLessThanOrEqual(1);
  });
});
