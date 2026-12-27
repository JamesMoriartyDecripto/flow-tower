import type { TraceEvent, TraceRun, TraceStep } from '../../core/trace';
import { busy } from './stats';

export interface AgentTime {
  agent: string;
  total: number;
  model: number;
  tools: number;
  other: number;
}

export interface RunTimes {
  rows: AgentTime[];
  leftOut: number;
}

export interface Reread {
  file: string;
  runs: number;
  reads: number;
  events: string[];
}

export interface Rereads {
  files: number;
  rows: Reread[];
}

export interface Repeats {
  extra: number;
  total: number;
  events: string[];
}

type RunEvent = TraceEvent & { run: TraceRun };

const READ_ROWS = 12;
const MIN_RUNS = 2;

function withRun(events: TraceEvent[]): RunEvent[] {
  return events.filter((e): e is RunEvent => e.run !== undefined);
}

function timed(run: TraceRun): TraceStep[] {
  return run.steps.filter((s) => s.end > s.start);
}

/** Per agent, the time of its runs: `model` the calls, `tools` the tool steps (time both cover counts as tools), `other` the rest. Runs rebuilt or with no timed step are left out and counted in `leftOut`. */
export function runTimes(events: TraceEvent[]): RunTimes {
  const byAgent = new Map<string, AgentTime>();
  let leftOut = 0;
  for (const e of withRun(events)) {
    const steps = timed(e.run);
    if (e.run.rebuilt || steps.length === 0) {
      leftOut++;
      continue;
    }
    const tools = busy(steps.filter((s) => s.kind === 'tool'));
    const union = busy(steps);
    const duration = e.end - e.start;
    const row = byAgent.get(e.run.agent) ?? { agent: e.run.agent, total: 0, model: 0, tools: 0, other: 0 };
    row.total += duration;
    row.model += union - tools;
    row.tools += tools;
    row.other += Math.max(0, duration - union);
    byAgent.set(e.run.agent, row);
  }
  return { rows: [...byAgent.values()], leftOut };
}

/** The files that tools read in two runs or more, the most runs first, at most twelve; `files` counts all of them. */
export function rereads(events: TraceEvent[]): Rereads {
  const byFile = new Map<string, { reads: number; ids: Set<string> }>();
  for (const e of withRun(events)) {
    for (const s of e.run.steps) {
      if (s.kind !== 'tool' || !s.name.startsWith('read') || s.target === undefined) continue;
      const entry = byFile.get(s.target) ?? { reads: 0, ids: new Set<string>() };
      entry.reads++;
      entry.ids.add(e.id);
      byFile.set(s.target, entry);
    }
  }
  const all = [...byFile]
    .filter(([, entry]) => entry.ids.size >= MIN_RUNS)
    .map(([file, entry]) => ({ file, runs: entry.ids.size, reads: entry.reads, events: [...entry.ids] }))
    .sort((a, b) => b.runs - a.runs);
  return { files: all.length, rows: all.slice(0, READ_ROWS) };
}

/** Tool calls, other than checks, that repeat one with the same name and input already made in the same run. */
export function repeats(events: TraceEvent[]): Repeats {
  let extra = 0;
  let total = 0;
  const ids: string[] = [];
  for (const e of withRun(events)) {
    const seen = new Set<string>();
    let repeated = 0;
    for (const s of e.run.steps) {
      if (s.kind !== 'tool' || s.tone === 'check') continue;
      total++;
      if (s.input === undefined) continue;
      const key = JSON.stringify([s.name, s.input.hash]);
      if (seen.has(key)) repeated++;
      seen.add(key);
    }
    if (repeated > 0) {
      extra += repeated;
      ids.push(e.id);
    }
  }
  return { extra, total, events: ids };
}
