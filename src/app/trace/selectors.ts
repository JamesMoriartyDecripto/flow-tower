import type { TraceEvent, TraceJob, TracePhase } from '../../core/trace';
import { axis, type TimeAxis } from './time';
import { eventsOf, trackOf } from './view';

/** Wraps a function so that a call with the same arguments (by reference) returns the previous result. */
function memo<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  let last: { args: A; result: R } | undefined;
  return (...args) => {
    if (last && last.args.every((arg, i) => Object.is(arg, args[i]))) return last.result;
    const result = fn(...args);
    last = { args, result };
    return result;
  };
}

function matchesQuery(event: TraceEvent, needle: string): boolean {
  const names = [event.title, event.run?.agent, ...(event.run?.files ?? []), ...(event.run?.steps.map((s) => s.name) ?? [])];
  return names.some((name) => name?.toLowerCase().includes(needle));
}

export const axisOf = memo((job: TraceJob, compress: boolean): TimeAxis => axis(eventsOf(job), compress));

/** The events on screen: inside the range (by share of the axis) and on a track that is not hidden. */
export const shownEvents = memo(
  (job: TraceJob, compress: boolean, range: [number, number], hidden: Set<string>): TraceEvent[] => {
    const time = axisOf(job, compress);
    return eventsOf(job).filter((event) => {
      const from = time.x(event.start);
      const to = time.x(event.end);
      const endsAfterStart = to > range[0] || from === range[0];
      const startsBeforeEnd = from < range[1] || range[1] === 1;
      return endsAfterStart && startsBeforeEnd && !hidden.has(trackOf(event));
    });
  },
);

/** Shown events narrowed to the picked ids (when any), then to those matching the query in any case. */
export const focusedEvents = memo((shown: TraceEvent[], picked: Set<string>, query: string): TraceEvent[] => {
  const picks = picked.size > 0 ? shown.filter((event) => picked.has(event.id)) : shown;
  const needle = query.toLowerCase();
  return needle ? picks.filter((event) => matchesQuery(event, needle)) : picks;
});

/** The job's phases holding only the focused events; phases left with none are dropped. */
export const scopedPhases = memo((job: TraceJob, focused: TraceEvent[]): TracePhase[] => {
  const keep = new Set(focused);
  return job.phases
    .map((phase) => ({ ...phase, events: phase.events.filter((event) => keep.has(event)) }))
    .filter((phase) => phase.events.length > 0);
});
