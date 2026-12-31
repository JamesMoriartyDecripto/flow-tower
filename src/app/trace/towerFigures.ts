import type { TraceEvent, TraceJob } from '../../core/trace.ts';
import { median } from './normal.ts';
import { judge, type Judged } from './judge.ts';
import { nodeRows, proposals, type NodeRow, type ProposalKind } from './nodeRows.ts';
import { costOf, span, withRun } from './stats.ts';

export interface NodeFigure {
  node?: string;
  agent: string;
  models: string[];
  jobs: number;
  runs: number;
  finished: number;
  cost?: number;
  costUnknown: number;
  medianMs: number;
  tools: number;
  failedTools: number;
  raised: number;
  kept: number;
  dropped: number;
  undecided: number;
}

export interface AdviceFigure {
  node?: string;
  agent: string;
  kind: ProposalKind;
  look: string;
  jobs: number;
}

export interface TowerFigures {
  jobs: number;
  from?: number;
  to?: number;
  endings: Record<Judged['answer'], number>;
  usual: { durationMs?: number; cost?: number; runs?: number; finished?: number };
  nodes: NodeFigure[];
  advice: AdviceFigure[];
}

interface JobFacts {
  events: TraceEvent[];
  ending: Judged['answer'];
  durationMs: number;
  cost?: number;
  runs: number;
  finished?: number;
  rows: NodeRow[];
}

function factsOf(job: TraceJob): JobFacts {
  const events = job.phases.flatMap((p) => p.events);
  const runs = withRun(events);
  return {
    events,
    ending: judge(job).answer,
    durationMs: span(events),
    cost: runs.length > 0 ? costOf(events).known : undefined,
    runs: runs.length,
    finished: runs.length > 0 ? runs.filter((e) => !e.failed).length / runs.length : undefined,
    rows: nodeRows(events),
  };
}

function medianOf(values: number[]): number | undefined {
  return values.length === 0 ? undefined : median(values);
}

function knownOf(values: (number | undefined)[]): number[] {
  return values.filter((v): v is number => v !== undefined);
}

/** The figures of all the jobs of one tower, from their recorded events only. */
export function towerFigures(jobs: TraceJob[]): TowerFigures {
  const facts = jobs.map(factsOf);
  const all = facts.flatMap((f) => f.events);
  const endings: TowerFigures['endings'] = { yes: 0, 'not yet': 0, no: 0, 'not recorded': 0 };
  const jobsIn = new Map<string, number>();
  const advice = new Map<string, AdviceFigure>();
  for (const f of facts) {
    endings[f.ending]++;
    for (const row of f.rows) jobsIn.set(row.key, (jobsIn.get(row.key) ?? 0) + 1);
    for (const p of proposals(f.rows)) {
      const id = `${p.kind} ${p.row.key}`;
      const line = advice.get(id);
      if (line) line.jobs++;
      else advice.set(id, { node: p.row.node, agent: p.row.agent, kind: p.kind, look: p.look, jobs: 1 });
    }
  }
  return {
    jobs: jobs.length,
    from: all.length > 0 ? Math.min(...all.map((e) => e.start)) : undefined,
    to: all.length > 0 ? Math.max(...all.map((e) => e.end)) : undefined,
    endings,
    usual: {
      durationMs: medianOf(facts.map((f) => f.durationMs)),
      cost: medianOf(knownOf(facts.map((f) => f.cost))),
      runs: medianOf(facts.map((f) => f.runs)),
      finished: medianOf(knownOf(facts.map((f) => f.finished))),
    },
    nodes: nodeRows(all).map((row) => ({
      node: row.node,
      agent: row.agent,
      models: row.models,
      jobs: jobsIn.get(row.key) ?? 0,
      runs: row.runs,
      finished: row.finished,
      cost: row.cost.known,
      costUnknown: row.cost.unknown,
      medianMs: median(row.events.map((e) => e.end - e.start)),
      tools: row.tools,
      failedTools: row.failedTools,
      raised: row.raised,
      kept: row.kept,
      dropped: row.dropped,
      undecided: row.undecided,
    })),
    advice: [...advice.values()].sort((a, b) => b.jobs - a.jobs),
  };
}
