import type { TraceEvent, TracePhase, TraceFinding } from '../../core/trace';
import { busy, costOf, span, type Cost } from './stats';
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

export interface Objection {
  finding: TraceFinding;
  event: TraceEvent;
}

export interface ReviewRound {
  name: string;
  runs: TraceEvent[];
  severity: Record<TraceFinding['severity'], number>;
  cost: Cost;
  lost: number;
  objections: Objection[];
}

const SEVERITY_RANK: Record<TraceFinding['severity'], number> = { high: 1, medium: 2, low: 3 };

function objectionsOf(runs: TraceEvent[]): Objection[] {
  const all = runs.flatMap((event) => (event.run?.findings ?? []).map((finding) => ({ finding, event })));
  const rank = ({ finding }: Objection) => (finding.outcome === 'fixed' ? 0 : SEVERITY_RANK[finding.severity]);
  return all.sort((a, b) => rank(a) - rank(b));
}

/** Each review phase with a verdict or with only failed runs: its runs, its findings by severity, its cost, its lost answers and its objections. */
export function reviewRounds(phases: TracePhase[]): ReviewRound[] {
  return phases.flatMap((phase) => {
    const runs = phase.events.filter((e) => e.run?.verdict !== undefined);
    const attempts = phase.events.filter((e) => e.run !== undefined);
    const allFailed = phase.kind === 'review' && attempts.length > 0 && attempts.every((e) => e.failed);
    if (runs.length === 0 && !allFailed) return [];
    const severity = { high: 0, medium: 0, low: 0 };
    for (const e of runs) for (const f of e.run?.findings ?? []) severity[f.severity]++;
    const lost = attempts.filter((e) => e.failed).length;
    return [{ name: phase.name, runs, severity, cost: costOf(attempts), lost, objections: objectionsOf(attempts) }];
  });
}
