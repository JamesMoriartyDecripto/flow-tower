import type { TraceEvent, TraceJob } from '../../core/trace.ts';
import { MIN_EARLIER, judge as usualJudge, median, type UsualWord } from './normal.ts';
import { judge, type Judged } from './judge.ts';
import { nodeRows, proposals, type NodeRow, type ProposalKind } from './nodeRows.ts';
import { costOf, span, withRun } from './stats.ts';

export interface NodeFigure {
  key: string;
  node?: string;
  agent: string;
  models: string[];
  jobs: number;
  runs: number;
  finished: number;
  cost?: number;
  costUnknown: number;
  medianCost?: number;
  medianMs: number;
  tools: number;
  failedTools: number;
  raised: number;
  kept: number;
  dropped: number;
  undecided: number;
}

export interface AdviceFigure {
  key: string;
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
      else advice.set(id, { key: p.row.key, node: p.row.node, agent: p.row.agent, kind: p.kind, look: p.look, jobs: 1 });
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
      key: row.key,
      node: row.node,
      agent: row.agent,
      models: row.models,
      jobs: jobsIn.get(row.key) ?? 0,
      runs: row.runs,
      finished: row.finished,
      cost: row.cost.known,
      costUnknown: row.cost.unknown,
      medianCost: medianOf(withRun(row.events).flatMap((e) => e.run.cost ?? [])),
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

export type Word = 'less' | 'more' | 'about the same';

export interface FigureRow {
  name: string;
  before?: number;
  after?: number;
  word?: Word;
}

export interface NodeSide {
  runs: number;
  finished: number;
  medianCost?: number;
  medianMs: number;
  failedShare?: number;
}

export interface NodeCompare {
  node?: string;
  agent: string;
  before?: NodeSide;
  after?: NodeSide;
}

export interface BeforeAfter {
  before: TowerFigures;
  after: TowerFigures;
  across: number;
  rows: FigureRow[];
  nodes: NodeCompare[];
  advice: { gone: AdviceFigure[]; new: AdviceFigure[]; still: AdviceFigure[]; unsure: AdviceFigure[] };
}

type UsualKey = keyof TowerFigures['usual'];

const USUAL: { key: UsualKey; name: string }[] = [
  { key: 'durationMs', name: 'Start to end' },
  { key: 'cost', name: 'Cost' },
  { key: 'runs', name: 'Runs' },
  { key: 'finished', name: 'Finished' },
];

const WORDS: Record<UsualWord, Word> = {
  'less than usual': 'less',
  'more than usual': 'more',
  'as usual': 'about the same',
};

function usualCountsOf(side: TraceJob[]): Record<UsualKey, number> {
  const facts = side.map(factsOf);
  return {
    durationMs: facts.length,
    cost: facts.filter((f) => f.cost !== undefined).length,
    runs: facts.length,
    finished: facts.filter((f) => f.finished !== undefined).length,
  };
}

function sideOf(node: NodeFigure | undefined): NodeSide | undefined {
  if (node === undefined) return undefined;
  return {
    runs: node.runs,
    finished: node.finished / node.runs,
    medianCost: node.medianCost,
    medianMs: node.medianMs,
    failedShare: node.tools > 0 ? node.failedTools / node.tools : undefined,
  };
}

function adviceMap(figures: TowerFigures): Map<string, AdviceFigure> {
  return new Map(figures.advice.map((a) => [`${a.kind} ${a.key}`, a]));
}

function jobsOfNode(side: TowerFigures, key: string): number {
  return side.nodes.find((n) => n.key === key)?.jobs ?? 0;
}

/** The jobs that ended before `since` against those that started at or after it, with what changed between them. */
export function beforeAfter(jobs: TraceJob[], since: number): BeforeAfter {
  const timed = jobs.flatMap((job) => {
    const events = job.phases.flatMap((p) => p.events);
    if (events.length === 0) return [];
    return [{ job, start: Math.min(...events.map((e) => e.start)), end: Math.max(...events.map((e) => e.end)) }];
  });
  const beforeJobs = timed.filter((t) => t.end < since).map((t) => t.job);
  const afterJobs = timed.filter((t) => t.start >= since).map((t) => t.job);
  const before = towerFigures(beforeJobs);
  const after = towerFigures(afterJobs);
  const countB = usualCountsOf(beforeJobs);
  const countA = usualCountsOf(afterJobs);
  const rows = USUAL.map(({ key, name }): FigureRow => {
    const row: FigureRow = { name, before: before.usual[key], after: after.usual[key] };
    if (countB[key] < MIN_EARLIER || countA[key] < MIN_EARLIER) return row;
    const { word } = usualJudge(row.after ?? 0, row.before ?? 0);
    return { ...row, word: WORDS[word] };
  });
  const beforeNodes = new Map(before.nodes.map((n) => [n.key, n]));
  const afterNodes = new Map(after.nodes.map((n) => [n.key, n]));
  const nodes = [...new Set([...beforeNodes.keys(), ...afterNodes.keys()])].flatMap((key) => {
    const b = beforeNodes.get(key);
    const a = afterNodes.get(key);
    const own = b ?? a;
    return own ? [{ node: own.node, agent: own.agent, before: sideOf(b), after: sideOf(a) }] : [];
  });
  const beforeAdvice = adviceMap(before);
  const afterAdvice = adviceMap(after);
  const ranEnough = (key: string) => jobsOfNode(before, key) >= MIN_EARLIER && jobsOfNode(after, key) >= MIN_EARLIER;
  const advice: BeforeAfter['advice'] = { gone: [], new: [], still: [], unsure: [] };
  for (const [id, figure] of new Map([...beforeAdvice, ...afterAdvice])) {
    if (!ranEnough(figure.key)) advice.unsure.push(figure);
    else if (!afterAdvice.has(id)) advice.gone.push(figure);
    else if (!beforeAdvice.has(id)) advice.new.push(figure);
    else advice.still.push(figure);
  }
  return {
    before,
    after,
    across: timed.length - beforeJobs.length - afterJobs.length,
    rows,
    nodes,
    advice,
  };
}
