import { dollars } from '../../core/numbers.ts';
import type { TraceEvent } from '../../core/trace';

const IDLE_MS = 10 * 60e3;
const MIN_GAP_MS = 40e3;

type Timed = Pick<TraceEvent, 'start' | 'end'>;

interface Span {
  from: number;
  to: number;
  x0: number;
  x1: number;
  gap: boolean;
}

export interface AxisGap {
  from: number;
  to: number;
  x0: number;
  x1: number;
}

export interface TimeAxis {
  gaps: AxisGap[];
  x: (t: number) => number;
  t: (x: number) => number;
}

function buildSpans(events: Timed[]): { spans: Span[]; length: number } {
  const spans: Span[] = [];
  let length = 0;
  let end = events[0].start;
  const push = (from: number, to: number, width: number, gap: boolean) => {
    spans.push({ from, to, x0: length, x1: length + width, gap });
    length += width;
  };
  const busy = events.reduce((sum, e) => sum + (e.end - e.start), 0);
  const gapWidth = Math.max(busy * 0.05, MIN_GAP_MS);
  for (const e of events) {
    if (e.start > end) {
      const idle = e.start - end;
      const long = idle > IDLE_MS;
      push(end, e.start, long ? gapWidth : idle, long);
    }
    if (e.end > end) {
      const from = Math.max(end, e.start);
      push(from, e.end, e.end - from, false);
    }
    end = Math.max(end, e.end);
  }
  return { spans, length };
}

function locate(spans: Span[], value: number, upper: 'to' | 'x1'): Span {
  let lo = 0;
  let hi = spans.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (value <= spans[mid][upper]) hi = mid;
    else lo = mid + 1;
  }
  return spans[lo];
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function timeToLength(spans: Span[], t: number): number {
  const s = locate(spans, t, 'to');
  const k = clamp01((t - s.from) / ((s.to - s.from) || 1));
  return s.x0 + k * (s.x1 - s.x0);
}

function lengthToTime(spans: Span[], x: number): number {
  const s = locate(spans, x, 'x1');
  const k = clamp01((x - s.x0) / ((s.x1 - s.x0) || 1));
  return s.from + k * (s.to - s.from);
}

/**
 * Maps event times to a 0..1 horizontal axis. Idle time over 10 minutes becomes a short gap;
 * the gaps are returned so the view can label them.
 */
export function axis(events: Timed[]): TimeAxis {
  if (events.length === 0) return { gaps: [], x: () => 0, t: () => 0 };
  const { spans, length } = buildSpans(events);
  if (length === 0) return { gaps: [], x: () => 0, t: () => events[0].start };
  const width = length;
  return {
    gaps: spans
      .filter((s) => s.gap)
      .map((s) => ({ from: s.from, to: s.to, x0: s.x0 / width, x1: s.x1 / width })),
    x: (t) => timeToLength(spans, t) / width,
    t: (x) => lengthToTime(spans, x * width),
  };
}

export function duration(ms: number): string {
  const seconds = Math.round(ms / 1e3);
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.round(ms / 6e4);
  if (minutes < 60) return `${minutes} min`;
  if (ms < 1728e5) return `${(ms / 36e5).toFixed(1)} h`;
  return `${Math.round(ms / 864e5)} days`;
}

const clockWithDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const clockTime = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

/** The clock time, with the day only when it differs from `previous`, the tick before. */
export function clock(t: number, previous?: number): string {
  const day = (v: number) => new Date(v).toDateString();
  const sameDay = previous !== undefined && day(previous) === day(t);
  return (sameDay ? clockTime : clockWithDay).format(t);
}

export function usd(cost: number | undefined): string {
  return cost === undefined ? 'unknown' : dollars(cost);
}
