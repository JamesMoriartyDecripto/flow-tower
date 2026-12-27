import type { TraceEvent, TracePhase, TraceFinding } from '../../core/trace';
import { busy, span } from './stats';

export interface PhaseTime {
  name: string;
  total: number;
  working: number;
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

export interface ReviewRound {
  name: string;
  runs: TraceEvent[];
  severity: Record<TraceFinding['severity'], number>;
}

/** Each review phase: its runs with their verdicts, and its findings counted by severity. */
export function reviewRounds(phases: TracePhase[]): ReviewRound[] {
  return phases
    .map((phase) => {
      const runs = phase.events.filter((e) => e.run?.verdict !== undefined);
      const severity = { high: 0, medium: 0, low: 0 };
      for (const e of runs) for (const f of e.run?.findings ?? []) severity[f.severity]++;
      return { name: phase.name, runs, severity };
    })
    .filter((round) => round.runs.length > 0);
}
