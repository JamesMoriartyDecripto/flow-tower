import type { TraceEvent } from '../../core/trace';
import { feedLines, type FeedLine } from './feedModel';
import { focusedEvents, shownEvents } from './selectors';
import { clipIds } from './store';

type LinesState = Omit<Parameters<typeof clipIds>[0], 'head' | 'from'>;

/** The events the replay feed shows for the state: the events on screen, or only the clip's when it has some on screen. */
export function feedEvents(state: LinesState): TraceEvent[] {
  if (!state.job) return [];
  const events = focusedEvents(shownEvents(state.job, state.settled, state.hidden), state.picked, state.query);
  const ids = new Set(clipIds(state));
  return ids.size > 0 ? events.filter((event) => ids.has(event.id)) : events;
}

/** The lines the replay feed shows for the state. */
export function linesOf(state: LinesState): FeedLine[] {
  return feedLines(feedEvents(state));
}
