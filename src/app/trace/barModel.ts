import type { TraceEvent } from '../../core/trace';
import type { TimeAxis } from './time';
import { rowsOf, trackOf } from './view';

/** A visible part of the axis, as its start and end shares (0..1). */
export type Visible = [number, number];

export interface Tick {
  t: number;
  x: number;
}

export interface Placed {
  left: number;
  width: number;
}

export interface Lane {
  track: string;
  row: Map<TraceEvent, number>;
  n: number;
}

const STEPS_MIN = [1, 2, 5, 10, 15, 30, 60, 120, 240, 720, 1440];
const MIN_MS = 60e3;
const MIN_SPACING = 0.06;

function stepOf(worked: number): number {
  return STEPS_MIN.map((m) => m * MIN_MS).find((s) => worked / s <= 9) ?? 1728e5;
}

/** Round-time ticks inside the visible part, as shares of that part. Ticks in a gap are dropped; ticks closer than 6% are skipped. */
export function ticks(axis: TimeAxis, [a, b]: Visible): Tick[] {
  const t0 = axis.t(a);
  const t1 = axis.t(b);
  const hidden = axis.gaps.reduce((sum, g) => sum + Math.max(0, Math.min(t1, g.to) - Math.max(t0, g.from)), 0);
  const step = stepOf(Math.max(MIN_MS, t1 - t0 - hidden));
  const out: Tick[] = [];
  let t = Math.ceil(t0 / step) * step;
  while (t < t1) {
    const gap = axis.gaps.find((g) => t > g.from && t < g.to);
    if (gap) {
      t = Math.ceil(gap.to / step) * step;
      continue;
    }
    const x = (axis.x(t) - a) / (b - a);
    const last = out.at(-1);
    if (!last || x - last.x >= MIN_SPACING) out.push({ t, x });
    t += step;
  }
  return out;
}

/** Left and width of a span as shares of the visible part; undefined when the span lies outside it. */
export function placed(axis: TimeAxis, [a, b]: Visible, start: number, end: number): Placed | undefined {
  const x0 = axis.x(start);
  const x1 = axis.x(end);
  if (x1 < a || x0 > b) return undefined;
  return { left: (x0 - a) / (b - a), width: (x1 - x0) / (b - a) };
}

/**
 * The gaps whose label can be written: it starts inside the visible part, it is wider than `minPx`,
 * and it does not run into the label (`tickLabelPx` wide) of any shown tick. Widths are in pixels.
 */
export function clearGaps<T extends Placed>(
  gaps: T[],
  shown: Tick[],
  clipWidth: number,
  tickLabelPx: number,
  minPx: number,
): T[] {
  return gaps.filter((g) => {
    const left = g.left * clipWidth;
    const right = left + g.width * clipWidth;
    if (g.left < 0 || g.left >= 1 || right - left <= minPx) return false;
    return shown.every((t) => t.x * clipWidth + tickLabelPx <= left || t.x * clipWidth >= right);
  });
}

/** The visible part widened by one of its own widths on each side, kept inside the axis. */
export function drawnRange([a, b]: Visible): Visible {
  const w = b - a;
  return [Math.max(0, a - w), Math.min(1, b + w)];
}

/** True when `range` lies inside `drawn` and is at least a sixth of its width, so the drawn lane can keep showing it. */
export function drawnStill(drawn: Visible, [a, b]: Visible): boolean {
  const eps = 1e-9;
  return a >= drawn[0] - eps && b <= drawn[1] + eps && b - a >= (drawn[1] - drawn[0]) / 6 - eps;
}

/** Width and shift of a layer drawn over `drawn`, as percentages of the lane and of the layer's own width. */
export function layerStyle([d0, d1]: Visible, [a, b]: Visible): { width: number; x: number } {
  return { width: ((d1 - d0) / (b - a)) * 100, x: (-(a - d0) / (d1 - d0)) * 100 };
}

/** Pixels of an event, placed as shares of `drawn`, that lie left of the `settled` range; never more than its own width. */
export function leadPx(left: number, width: number, [d0, d1]: Visible, [s0, s1]: Visible, clipWidth: number): number {
  const span = d1 - d0;
  const start = d0 + left * span;
  return (Math.min(Math.max(0, s0 - start), width * span) * clipWidth) / (s1 - s0);
}

/** The overlap rows of each track's events, in the order of `tracks`. */
export function laneRows(events: TraceEvent[], tracks: string[]): Lane[] {
  return tracks.map((track) => ({ track, ...rowsOf(events.filter((e) => trackOf(e) === track)) }));
}
