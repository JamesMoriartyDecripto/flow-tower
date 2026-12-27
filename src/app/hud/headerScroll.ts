export interface WheelDelta {
  deltaX: number;
  deltaY: number;
  ctrlKey: boolean;
}

export interface Scroller {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
}

const TOLERANCE_PX = 1;

/**
 * The sideways shift a wheel asks the header for: a mostly vertical wheel moves it by its vertical
 * delta, kept inside what is left to scroll. Ctrl + wheel zooms, a mostly horizontal wheel is left to
 * the browser, and a header that does not overflow does not move.
 */
export function wheelShift(e: WheelDelta, el: Scroller): number {
  if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return 0;
  const toStart = 0 - el.scrollLeft;
  const toEnd = el.scrollWidth - el.clientWidth - el.scrollLeft;
  return Math.min(Math.max(e.deltaY, toStart), Math.max(toEnd, 0));
}

/** Which sides of a scroller hide content, ignoring less than a pixel of rounding. */
export function edges(el: Scroller): { left: boolean; right: boolean } {
  return {
    left: el.scrollLeft > TOLERANCE_PX,
    right: el.scrollWidth - el.clientWidth - el.scrollLeft > TOLERANCE_PX,
  };
}
