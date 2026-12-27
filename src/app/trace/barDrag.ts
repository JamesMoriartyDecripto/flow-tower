import type { Visible } from './barModel';

/** The shortest visible range, as a share of the axis, so one event stays clickable. */
export const MIN_SPAN = 0.004;

/** Which part of the visible range a pointer or key moves. */
export type Side = 'start' | 'end' | 'window';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** A window of the given width at the given start, kept inside the axis. */
function windowAt(start: number, width: number): Visible {
  const w = clamp(width, MIN_SPAN, 1);
  const s = clamp(start, 0, 1 - w);
  return [s, s + w];
}

/** Shifts the whole window by `delta` shares of the axis, keeping its width. */
export function panned([a, b]: Visible, delta: number): Visible {
  return windowAt(a + delta, b - a);
}

/** Moves one handle by `delta` shares of the axis; the other handle stays put. */
export function movedRange(range: Visible, side: Side, delta: number): Visible {
  const [a, b] = range;
  if (side === 'window') return panned(range, delta);
  if (side === 'start') return [clamp(a + delta, 0, b - MIN_SPAN), b];
  return [a, clamp(b + delta, a + MIN_SPAN, 1)];
}

/**
 * Scales the window by the wheel `delta` (positive zooms out), keeping the point at `at`
 * (a share of the window, 0 to 1) under the pointer.
 */
export function zoomed([a, b]: Visible, at: number, delta: number): Visible {
  const width = clamp((b - a) * Math.exp(delta * 0.0022), MIN_SPAN, 1);
  return windowAt(a + at * (b - a - width), width);
}
