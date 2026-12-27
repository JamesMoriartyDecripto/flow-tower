import type { TraceJob } from '../../core/trace';
import { REPLAY_MS, type Span } from './replay';
import { axisOf } from './selectors';
import { eventsOf } from './view';

export const MIN_SPAN = 0.001;
const REPLAY_MS_PER_EVENT = 3e3;
const REPLAY_MS_MIN = 6e3;

function widened([a, b]: Span): Span {
  const start = Math.max(0, Math.min(a, 1 - MIN_SPAN));
  return [start, Math.max(b, start + MIN_SPAN)];
}

/** The axis stretches covered by the events with these ids, sorted, with touching or overlapping ones merged. */
export function spansOf(job: TraceJob, ids: string[]): Span[] {
  const time = axisOf(job);
  const wanted = new Set(ids);
  const raw = eventsOf(job)
    .filter((event) => wanted.has(event.id))
    .map((event): Span => widened([time.x(event.start), time.x(event.end)]))
    .sort((p, q) => p[0] - q[0]);
  const merged: Span[] = [];
  for (const span of raw) {
    const last = merged.at(-1);
    if (last && span[0] <= last[1]) last[1] = Math.max(last[1], span[1]);
    else merged.push(span);
  }
  return merged;
}

/** The spans cut to the range, with the empty ones dropped. */
export function spansIn(spans: Span[], range: Span): Span[] {
  return spans
    .map(([a, b]): Span => [Math.max(a, range[0]), Math.min(b, range[1])])
    .filter(([a, b]) => b > a);
}

/** How long a replay of `count` events lasts at speed 1: the whole range for 0, else 3 s an event within 6 s to REPLAY_MS. */
export function replayMs(count: number): number {
  if (count === 0) return REPLAY_MS;
  return Math.min(REPLAY_MS, Math.max(REPLAY_MS_MIN, count * REPLAY_MS_PER_EVENT));
}
