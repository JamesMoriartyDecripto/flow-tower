import type { TraceEvent } from '../../core/trace';
import { clock, duration } from './time';
import { phaseLine } from './words';

/** The lines the tooltip of one event shows: its phase, its title, who did it with the duration, and `Failed`. */
export function eventLabel(event: TraceEvent, phase?: string): string[] {
  const who = `${event.run?.agent ?? event.who} · ${duration(event.end - event.start)}`;
  return [phase, event.title, who, event.failed ? 'Failed' : undefined].filter((line): line is string => line !== undefined);
}

/** The lines the tooltip of a phase shows: its name, its span on the clock with the duration, and its events in one line. */
export function phaseLabel(phase: { name: string; events: TraceEvent[] }): string[] {
  const start = Math.min(...phase.events.map((e) => e.start));
  const end = Math.max(...phase.events.map((e) => e.end));
  return [phase.name, `${clock(start)}–${clock(end, start)} · ${duration(end - start)}`, phaseLine(phase.events)];
}
