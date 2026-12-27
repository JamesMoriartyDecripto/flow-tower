import { describe, expect, it } from 'vitest';
import { MIN_SPAN, movedRange, panned, zoomed } from '../src/app/trace/barDrag';
import type { Visible } from '../src/app/trace/barModel';
import { idsIn, sweepBox, wheelRange } from '../src/app/trace/laneHands';
import { dotKey } from '../src/app/trace/chartParts';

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

/** A wheel event with only the fields the lanes read. */
function wheel(init: { deltaX?: number; deltaY?: number; clientX?: number; shiftKey?: boolean; ctrlKey?: boolean }) {
  return { deltaX: 0, deltaY: 0, clientX: 0, shiftKey: false, ctrlKey: false, ...init } as WheelEvent;
}

/** A clip box from x 100 to x 300, so a pointer at x 200 sits at the middle. */
const BOX = { left: 100, width: 200 } as DOMRect;

describe('the lanes wheel', () => {
  it('zooms in at the pointer when the lanes fit', () => {
    const [a, b] = wheelRange(wheel({ deltaY: -100, clientX: 200 }), [0.2, 0.6], BOX, false) as Visible;
    expect(b - a).toBeLessThan(0.4);
    expect(a + 0.5 * (b - a)).toBeCloseTo(0.4);
  });

  it('pans with Shift + wheel', () => {
    const [a, b] = wheelRange(wheel({ deltaY: 800, shiftKey: true }), [0.2, 0.6], BOX, false) as Visible;
    expectRange([a, b], [0.6, 1]);
  });

  it('pans with a sideways wheel', () => {
    const [a, b] = wheelRange(wheel({ deltaX: 400, clientX: 200 }), [0.2, 0.6], BOX, false) as Visible;
    expectRange([a, b], [0.4, 0.8]);
  });

  it('leaves a plain vertical wheel to scroll the overflowing lanes', () => {
    expect(wheelRange(wheel({ deltaY: 100, clientX: 200 }), [0.2, 0.6], BOX, true)).toBeUndefined();
  });

  it('zooms with Ctrl + wheel even when the lanes overflow', () => {
    const range = wheelRange(wheel({ deltaY: -100, ctrlKey: true, clientX: 200 }), [0.2, 0.6], BOX, true);
    expect(range).toBeDefined();
    expect((range as Visible)[1] - (range as Visible)[0]).toBeLessThan(0.4);
  });
});

describe('a chart dot with the button role', () => {
  it('opens on Enter and on Space, the two keys a button answers', () => {
    expect(dotKey('Enter')).toBe(true);
    expect(dotKey(' ')).toBe(true);
  });

  it('ignores other keys', () => {
    expect(dotKey('a')).toBe(false);
    expect(dotKey('Tab')).toBe(false);
  });
});

describe('the lane sweep box', () => {
  it('covers the same rectangle whichever way the drag runs', () => {
    const want = { left: 10, top: 10, width: 40, height: 30 };
    expect(sweepBox({ x0: 10, y0: 10, x1: 50, y1: 40, add: false })).toEqual(want);
    expect(sweepBox({ x0: 50, y0: 40, x1: 10, y1: 10, add: false })).toEqual(want);
    expect(sweepBox({ x0: 50, y0: 10, x1: 10, y1: 40, add: false })).toEqual(want);
    expect(sweepBox({ x0: 10, y0: 40, x1: 50, y1: 10, add: false })).toEqual(want);
  });
});

/** A shown event button at the given client rectangle, with its id. */
function button(id: string, left: number, top: number, right: number, bottom: number) {
  return { dataset: { id }, getBoundingClientRect: () => ({ left, top, right, bottom }) } as unknown as HTMLElement;
}

describe('the events a sweep picks', () => {
  it('returns the events that touch the box and not the others', () => {
    const root = {
      querySelectorAll: () => [
        button('inside', 20, 20, 30, 30),
        button('edge', 0, 20, 10, 30),
        button('far', 60, 20, 70, 30),
        button('below', 20, 45, 30, 55),
      ],
    } as unknown as Element;
    expect(idsIn(root, { left: 10, top: 10, width: 40, height: 30 })).toEqual(['inside', 'edge']);
  });

  it('returns nothing with no lanes shown', () => {
    expect(idsIn(null, { left: 0, top: 0, width: 100, height: 100 })).toEqual([]);
  });
});
