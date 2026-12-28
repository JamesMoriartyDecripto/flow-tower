import type { TraceEvent, TraceRun, TraceStep } from '../../core/trace';

export interface ModelSpeed {
  model: string;
  calls: number;
  timed: number;
  usual?: number;
  slow?: number;
  perSecond?: number;
}

export interface CutAnswers {
  agent: string;
  cut: number;
  known: number;
  events: TraceEvent[];
}

export interface ContextLine {
  event: TraceEvent;
  points: number[];
}

const MIN_CONTEXT_CALLS = 5;
const FAST_MS = 500;
const MIN_OUTPUT_TOKENS = 50;

export function callsOf(run: TraceRun): TraceStep[] {
  return run.steps.filter((s) => s.kind === 'call').sort((a, b) => a.start - b.start);
}

function durationOf(step: TraceStep): number {
  return step.end - step.start;
}

/** The value at `share` of the sorted values, by nearest rank; undefined for none. */
function rank(values: number[], share: number): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(share * sorted.length) - 1];
}

/** Per model, its calls, the usual and slow durations of the timed calls, and output tokens a second. */
export function modelSpeed(events: TraceEvent[]): ModelSpeed[] {
  const groups = new Map<string, TraceStep[]>();
  for (const e of events) {
    if (!e.run) continue;
    const model = e.run.model ?? 'unknown';
    groups.set(model, [...(groups.get(model) ?? []), ...callsOf(e.run)]);
  }
  return [...groups]
    .filter(([, calls]) => calls.length > 0)
    .map(([model, calls]): ModelSpeed => {
      const timed = calls.filter((c) => durationOf(c) > 0);
      const rates = calls.flatMap((c) =>
        c.outputTokens !== undefined && durationOf(c) > FAST_MS && c.outputTokens > MIN_OUTPUT_TOKENS
          ? [c.outputTokens / (durationOf(c) / 1e3)]
          : [],
      );
      return {
        model,
        calls: calls.length,
        timed: timed.length,
        usual: rank(timed.map(durationOf), 0.5),
        slow: rank(timed.map(durationOf), 0.9),
        perSecond: rank(rates, 0.5),
      };
    })
    .sort((a, b) => b.calls - a.calls);
}

/** Per agent that records `limited` on a call: its cut and known calls, the runs with a cut call, the largest share first. */
export function cutAnswers(events: TraceEvent[]): CutAnswers[] {
  const groups = new Map<string, CutAnswers>();
  for (const e of events) {
    if (!e.run) continue;
    const recorded = callsOf(e.run).flatMap((c) => (c.limited === undefined ? [] : [c.limited]));
    if (recorded.length === 0) continue;
    const cut = recorded.filter((v) => v).length;
    const group = groups.get(e.run.agent) ?? { agent: e.run.agent, cut: 0, known: 0, events: [] };
    groups.set(e.run.agent, {
      ...group,
      cut: group.cut + cut,
      known: group.known + recorded.length,
      events: cut > 0 ? [...group.events, e] : group.events,
    });
  }
  return [...groups.values()].sort((a, b) => b.cut / b.known - a.cut / a.known);
}

/** Per run with at least 5 calls that record input tokens, in time order: those tokens at each call. */
export function contextLines(events: TraceEvent[]): ContextLine[] {
  return [...events]
    .sort((a, b) => a.start - b.start)
    .flatMap((event) => {
      if (!event.run) return [];
      const points = callsOf(event.run).flatMap((c) => (c.inputTokens === undefined ? [] : [c.inputTokens]));
      return points.length >= MIN_CONTEXT_CALLS ? [{ event, points }] : [];
    });
}
