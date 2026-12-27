import type { TraceEvent, TraceStep } from '../../core/trace';
import { shortTarget } from './feedModel';
import { usd } from './time';
import { countOf } from './words';

export interface Working {
  event: string;
  agent: string;
  model?: string;
  now?: TraceStep;
  rebuilt?: boolean;
  calls?: number;
  cost?: number;
}

function nowAt(steps: TraceStep[], t: number): TraceStep | undefined {
  const running = steps.find((step) => step.start <= t && t < step.end);
  if (running) return running;
  let last: TraceStep | undefined;
  for (const step of steps) {
    if (step.end <= t && (!last || step.end >= last.end)) last = step;
  }
  return last;
}

function costSoFar(steps: TraceStep[], t: number): { calls: number; cost?: number } {
  const ended = steps.filter((step) => step.kind === 'call' && step.end <= t);
  const costs = ended.flatMap((step) => (step.cost === undefined ? [] : [step.cost]));
  return { calls: ended.length, cost: costs.length ? costs.reduce((sum, cost) => sum + cost, 0) : undefined };
}

function doing(step: TraceStep | undefined): string {
  if (!step) return 'starting';
  if (step.kind === 'call') return 'waiting for the model';
  return step.target ? `${step.name} ${shortTarget(step.target)}` : step.name;
}

/** The two lines of a working run: agent and model; what it does, its calls and cost so far. */
export function nowLines(working: Working): [string, string] {
  const first = `${working.agent}${working.model ? ` (${working.model})` : ''}`;
  const parts = [doing(working.now)];
  if (working.rebuilt) {
    parts.push('its calls have no times');
  } else {
    parts.push(countOf(working.calls ?? 0, 'call', 'calls'));
    if (working.cost !== undefined) parts.push(`${usd(working.cost)} so far`);
  }
  return [first, parts.join(' · ')];
}

/** The runs working at t, by start: the step they are on, and their calls and cost so far. */
export function runningAt(events: TraceEvent[], t: number): Working[] {
  return events
    .flatMap((event) => (event.run && event.start <= t && t < event.end ? [{ event, run: event.run }] : []))
    .sort((a, b) => a.event.start - b.event.start)
    .map(({ event, run }) => {
      const now = nowAt(run.steps, t);
      const base = { event: event.id, agent: run.agent, model: run.model, now, rebuilt: run.rebuilt };
      return run.rebuilt ? base : { ...base, ...costSoFar(run.steps, t) };
    });
}
