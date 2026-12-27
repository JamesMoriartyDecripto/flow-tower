import { describe, expect, it } from 'vitest';
import { edges, wheelShift } from '../src/app/hud/headerScroll';

const wheel = (deltaX: number, deltaY: number, ctrlKey = false, deltaMode = 0) => ({
  deltaX,
  deltaY,
  deltaMode,
  ctrlKey,
});

describe('header wheel shift', () => {
  const mid = { scrollLeft: 100, scrollWidth: 1000, clientWidth: 400 };

  it('moves the header sideways by a mostly vertical wheel', () => {
    expect(wheelShift(wheel(0, 40), mid)).toBe(40);
    expect(wheelShift(wheel(0, -40), mid)).toBe(-40);
  });

  it('stops at the end of the overflow and at the start', () => {
    const nearEnd = { scrollLeft: 580, scrollWidth: 1000, clientWidth: 400 };
    expect(wheelShift(wheel(0, 100), nearEnd)).toBe(20);
    const atStart = { scrollLeft: 0, scrollWidth: 1000, clientWidth: 400 };
    expect(wheelShift(wheel(0, -100), atStart)).toBe(0);
    expect(wheelShift(wheel(0, 100), atStart)).toBe(100);
  });

  it('does not move at the far end when the wheel pushes further', () => {
    const atEnd = { scrollLeft: 600, scrollWidth: 1000, clientWidth: 400 };
    expect(wheelShift(wheel(0, 50), atEnd)).toBe(0);
  });

  it('turns a wheel in lines into pixels, 16 each', () => {
    expect(wheelShift(wheel(0, 3, false, 1), mid)).toBe(48);
    expect(wheelShift(wheel(0, -3, false, 1), mid)).toBe(-48);
  });

  it('turns a wheel in pages into the width of the scroller', () => {
    expect(wheelShift(wheel(0, 1, false, 2), mid)).toBe(400);
  });

  it('stops a wheel in lines or pages at the ends', () => {
    const nearEnd = { scrollLeft: 580, scrollWidth: 1000, clientWidth: 400 };
    expect(wheelShift(wheel(0, 1, false, 2), nearEnd)).toBe(20);
    const atStart = { scrollLeft: 0, scrollWidth: 1000, clientWidth: 400 };
    expect(wheelShift(wheel(0, -3, false, 1), atStart)).toBe(0);
  });

  it('leaves Ctrl + wheel to the zoom', () => {
    expect(wheelShift(wheel(0, 40, true), mid)).toBe(0);
  });

  it('leaves a mostly horizontal wheel to the browser', () => {
    expect(wheelShift(wheel(40, 10), mid)).toBe(0);
  });

  it('does not move a header that does not overflow', () => {
    const fits = { scrollLeft: 0, scrollWidth: 400, clientWidth: 400 };
    expect(wheelShift(wheel(0, 40), fits)).toBe(0);
  });
});

describe('header edges', () => {
  it('shows a hidden side on each end of the scroll', () => {
    expect(edges({ scrollLeft: 0, scrollWidth: 1000, clientWidth: 400 })).toEqual({ left: false, right: true });
    expect(edges({ scrollLeft: 600, scrollWidth: 1000, clientWidth: 400 })).toEqual({ left: true, right: false });
    expect(edges({ scrollLeft: 300, scrollWidth: 1000, clientWidth: 400 })).toEqual({ left: true, right: true });
  });

  it('ignores less than a pixel hidden on a side', () => {
    expect(edges({ scrollLeft: 1, scrollWidth: 1000, clientWidth: 400 }).left).toBe(false);
    expect(edges({ scrollLeft: 2, scrollWidth: 1000, clientWidth: 400 }).left).toBe(true);
    expect(edges({ scrollLeft: 599, scrollWidth: 1000, clientWidth: 400 }).right).toBe(false);
    expect(edges({ scrollLeft: 598, scrollWidth: 1000, clientWidth: 400 }).right).toBe(true);
  });

  it('hides nothing when the content fits', () => {
    expect(edges({ scrollLeft: 0, scrollWidth: 400, clientWidth: 400 })).toEqual({ left: false, right: false });
  });
});
