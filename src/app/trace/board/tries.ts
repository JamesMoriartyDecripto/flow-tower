import type { TraceEvent, TraceStep } from '../../../core/trace';
import { callsOf } from '../modelCalls';

const MAX_TRIES = 4;
const LIMIT_TOLERANCE = 0.02;
const MAX_LIMITS = 3;

export interface TryRow {
  event: TraceEvent;
  tries: { step: TraceStep; tokens: number; cut: boolean }[];
  lost: boolean;
}

function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

/** The runs with a call cut at its output limit, in time order, each with its last tries. */
export function cutRuns(events: TraceEvent[]): TryRow[] {
  return [...events]
    .sort((a, b) => a.start - b.start)
    .flatMap((event) => {
      if (!event.run) return [];
      const calls = callsOf(event.run);
      if (!calls.some((c) => c.limited === true)) return [];
      const tries = calls
        .flatMap((step) => (step.outputTokens === undefined ? [] : [{ step, tokens: step.outputTokens, cut: step.limited === true }]))
        .slice(-MAX_TRIES);
      return [{ event, tries, lost: event.failed }];
    });
}

/** The calls cut at their limit: how many, their known cost and share of all run cost, and the runs that had one. */
export function cutCost(events: TraceEvent[]): {
  count: number;
  cost: number | undefined;
  share: number | undefined;
  runs: TraceEvent[];
  lost: number;
} {
  const runs = events.filter((e) => e.run !== undefined && callsOf(e.run).some((c) => c.limited === true));
  const cutCalls = runs.flatMap((e) => (e.run ? callsOf(e.run).filter((c) => c.limited === true) : []));
  const known = cutCalls.flatMap((c) => (c.cost === undefined ? [] : [c.cost]));
  const cost = known.length === 0 ? undefined : sum(known);
  const total = sum(events.flatMap((e) => (e.run ? callsOf(e.run).flatMap((c) => (c.cost === undefined ? [] : [c.cost])) : [])));
  return {
    count: cutCalls.length,
    cost,
    share: cost === undefined || total === 0 ? undefined : cost / total,
    runs,
    lost: runs.filter((e) => e.failed).length,
  };
}

/** Whether some call records `limited`, cut or not. */
export function recordsLimits(events: TraceEvent[]): boolean {
  return events.some((e) => e.run !== undefined && callsOf(e.run).some((c) => c.limited !== undefined));
}

/** The token counts at which tries were cut, each once and rising; counts within 2% of each other are one, at most 3, the most frequent. */
export function limitsOf(rows: TryRow[]): number[] {
  const cuts = rows.flatMap((r) => r.tries.flatMap((t) => (t.cut ? [t.tokens] : []))).sort((a, b) => a - b);
  const groups: { at: number; last: number; count: number }[] = [];
  for (const tokens of cuts) {
    const group = groups[groups.length - 1];
    if (group && tokens <= group.last * (1 + LIMIT_TOLERANCE)) {
      group.last = tokens;
      group.count += 1;
    } else {
      groups.push({ at: tokens, last: tokens, count: 1 });
    }
  }
  return groups
    .sort((a, b) => b.count - a.count)
    .slice(0, MAX_LIMITS)
    .map((g) => g.at)
    .sort((a, b) => a - b);
}
