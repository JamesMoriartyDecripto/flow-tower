import type { TraceEvent, TracePhase } from '../../core/trace';
import { busy, span } from './stats';
import type { TimeAxis } from './time';

export interface PhaseTime {
  name: string;
  total: number;
  working: number;
}

export interface SpendStep {
  event: TraceEvent;
  x: number;
  total: number;
}

/** Each phase with a span: its time from the first event to the last, and the part a model was working. */
export function phaseTimes(phases: TracePhase[]): PhaseTime[] {
  return phases
    .map((phase) => ({
      name: phase.name,
      total: span(phase.events),
      working: busy(phase.events.filter((e) => e.run !== undefined)),
    }))
    .filter((row) => row.total > 0);
}

/** The model runs in order of their end, each with the running cost and its place on the range. */
export function spendSteps(events: TraceEvent[], axis: TimeAxis, range: [number, number]): SpendStep[] {
  const runs = events.filter((e) => e.run !== undefined).sort((a, b) => a.end - b.end);
  let total = 0;
  return runs.map((event) => {
    total += event.run?.cost ?? 0;
    const at = (axis.x(event.end) - range[0]) / (range[1] - range[0]);
    return { event, x: Math.min(1, Math.max(0, at)), total };
  });
}
