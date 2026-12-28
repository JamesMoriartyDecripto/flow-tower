import type { TraceEvent, TracePhase } from '../../core/trace';
import type { Part } from './chartParts';
import { busy, costOf } from './stats';
import { usd } from './time';

const HUES = ['var(--cost-orange)', 'var(--cost-cyan)', 'var(--cost-pink)', 'var(--cost-violet)', 'var(--cost-yellow)'];
const OTHER = 'var(--dim)';

export interface PhaseCost {
  name: string;
  parts: Part[];
  total: number;
  unknown: number;
}

export interface ModelRow {
  model: string;
  runs: number;
  cost?: number;
  unknown: number;
  time: number;
  cached?: number;
}

export interface RunDot {
  event: TraceEvent;
  agent: string;
  color: string;
  ms: number;
  cost: number;
  cut: number;
}

function sum(values: number[]): number {
  return values.reduce((total, v) => total + v, 0);
}

/** The colour of each agent by its cost over the whole job: the five costliest take the hues in order, the rest grey. */
export function agentHues(events: TraceEvent[]): Map<string, string> {
  const totals = new Map<string, number>();
  for (const { run } of events) {
    if (run) totals.set(run.agent, (totals.get(run.agent) ?? 0) + (run.cost ?? 0));
  }
  const ranked = [...totals].sort((a, b) => b[1] - a[1]);
  return new Map(ranked.map(([agent], i) => [agent, HUES[i] ?? OTHER]));
}

/** The legend for the agents in `hues`: each named agent with its hue, then grey for the rest when there are any. */
export function costLegend(hues: Map<string, string>): [string, string][] {
  const named = [...hues].filter(([, color]) => color !== OTHER).map(([agent, color]): [string, string] => [color, agent]);
  return [...hues.values()].includes(OTHER) ? [...named, [OTHER, 'other agents']] : named;
}

/** The known run costs of each phase, split by agent; a run with an unknown cost adds nothing. */
export function phaseCosts(phases: TracePhase[], hues: Map<string, string>): PhaseCost[] {
  return phases.map((phase) => {
    const byAgent = new Map<string, number>();
    for (const { run } of phase.events) {
      if (run?.cost !== undefined) byAgent.set(run.agent, (byAgent.get(run.agent) ?? 0) + run.cost);
    }
    const parts = [...byAgent].map(([agent, cost]) => ({
      value: cost,
      color: hues.get(agent) ?? OTHER,
      tip: `${phase.name}, ${agent}: ${usd(cost)}`,
    }));
    return { name: phase.name, parts, total: sum(parts.map((p) => p.value)), unknown: costOf(phase.events).unknown };
  });
}

/** The runs grouped by model: their count, known cost, time a model was working, and the share of input tokens read from cache. */
export function modelRows(events: TraceEvent[]): ModelRow[] {
  const groups = new Map<string, TraceEvent[]>();
  for (const e of events) {
    if (!e.run) continue;
    const model = e.run.model ?? 'unknown';
    groups.set(model, [...(groups.get(model) ?? []), e]);
  }
  return [...groups].map(([model, list]) => {
    const known = list.flatMap((e) => e.run?.cost ?? []);
    const tokens = list.flatMap((e) =>
      e.run?.inputTokens !== undefined && e.run.cachedTokens !== undefined ? [{ input: e.run.inputTokens, cached: e.run.cachedTokens }] : [],
    );
    const input = sum(tokens.map((t) => t.input));
    const cached = sum(tokens.map((t) => t.cached));
    return {
      model,
      runs: list.length,
      cost: known.length > 0 ? sum(known) : undefined,
      unknown: list.length - known.length,
      time: busy(list),
      cached: input > 0 ? cached / input : undefined,
    };
  });
}

/** One dot per run with a known cost: its time from start to end against that cost, coloured by agent. */
export function runDots(events: TraceEvent[], hues: Map<string, string>): RunDot[] {
  return events.flatMap((event) => {
    const { run } = event;
    if (run?.cost === undefined) return [];
    const limited = sum(run.steps.filter((s) => s.kind === 'call' && s.limited).map((s) => s.cost ?? 0));
    return [
      {
        event,
        agent: run.agent,
        color: hues.get(run.agent) ?? OTHER,
        ms: event.end - event.start,
        cost: run.cost,
        cut: Math.min(limited, run.cost),
      },
    ];
  });
}
