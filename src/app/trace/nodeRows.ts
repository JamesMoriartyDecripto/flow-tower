import type { TraceEvent, TraceRun } from '../../core/trace';
import { costOf, type Cost } from './stats';

export interface NodeRow {
  key: string;
  node?: string;
  agent: string;
  models: string[];
  runs: number;
  finished: number;
  cost: Cost;
  lost: Cost;
  tools: number;
  failedTools: number;
  raised: number;
  kept: number;
  dropped: number;
  undecided: number;
  events: TraceEvent[];
}

export type ProposalKind = 'cut' | 'steps' | 'silent' | 'alarms' | 'tools';

export interface Proposal {
  row: NodeRow;
  kind: ProposalKind;
  text: string;
  look: string;
  events: TraceEvent[];
}

type RunEvent = TraceEvent & { run: TraceRun };

function runsOf(events: TraceEvent[]): RunEvent[] {
  return events.filter((e): e is RunEvent => e.run !== undefined);
}

function rowOf(key: string, runs: RunEvent[]): NodeRow {
  const first = runs[0].run;
  const findings = runs.flatMap((e) => e.run.findings);
  const tools = runs.flatMap((e) => e.run.steps.filter((s) => s.kind === 'tool'));
  return {
    key,
    node: first.node,
    agent: first.agent,
    models: [...new Set(runs.flatMap((e) => e.run.model ?? []))],
    runs: runs.length,
    finished: runs.filter((e) => !e.failed).length,
    cost: costOf(runs),
    lost: costOf(runs.filter((e) => e.failed)),
    tools: tools.length,
    failedTools: tools.filter((s) => s.failed).length,
    raised: findings.length,
    kept: findings.filter((f) => f.outcome === 'fixed' || f.outcome === 'postponed').length,
    dropped: findings.filter((f) => f.outcome === 'dropped').length,
    undecided: findings.filter((f) => f.outcome === undefined).length,
    events: runs,
  };
}

/** One row per node, or per agent for runs without a node; the most costly first. */
export function nodeRows(events: TraceEvent[]): NodeRow[] {
  const groups = new Map<string, RunEvent[]>();
  for (const e of runsOf(events)) {
    const key = e.run.node !== undefined ? `node ${e.run.node}` : `agent ${e.run.agent}`;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  return [...groups]
    .map(([key, runs]) => rowOf(key, runs))
    .sort((a, b) => (b.cost.known ?? 0) - (a.cost.known ?? 0));
}

/** What to change in each node, by the cost it lost, then by the share of its runs or calls that show the fault. */
export function proposals(rows: NodeRow[]): Proposal[] {
  const found: { proposal: Proposal; share: number }[] = [];
  const add = (row: NodeRow, kind: ProposalKind, share: number, text: string, look: string, events: TraceEvent[]): void => {
    found.push({ proposal: { row, kind, text, look, events }, share });
  };
  for (const row of rows) {
    const name = row.node ?? row.agent;
    const withOutcome = (...outcomes: string[]): RunEvent[] =>
      runsOf(row.events).filter((e) => outcomes.includes(e.run.outcome ?? ''));
    const truncated = withOutcome('truncated-answer');
    const stepCapped = withOutcome('step-cap');
    const silent = withOutcome('no-verdict', 'empty-answer');
    const decided = row.kept + row.dropped;
    const raisedDropped = runsOf(row.events).filter((e) => e.run.findings.some((f) => f.outcome === 'dropped'));
    const failedCall = runsOf(row.events).filter((e) => e.run.steps.some((s) => s.kind === 'tool' && s.failed));
    if (row.runs >= 2 && truncated.length * 5 >= row.runs) {
      add(row, 'cut', truncated.length / row.runs, `${name} did not finish ${truncated.length} of ${row.runs} runs: the answer was cut at its limit.`, 'its output limit, or give it less to read', truncated);
    }
    if (stepCapped.length >= 1) {
      add(row, 'steps', stepCapped.length / row.runs, `${name} hit the step limit in ${stepCapped.length} of ${row.runs} runs.`, 'its step limit, or split its task', stepCapped);
    }
    if (row.runs >= 2 && silent.length * 5 >= row.runs) {
      add(row, 'silent', silent.length / row.runs, `${name} gave no verdict or an empty answer in ${silent.length} of ${row.runs} runs.`, 'its prompt or its model', silent);
    }
    if (decided >= 5 && row.dropped * 5 > decided * 3) {
      add(row, 'alarms', row.dropped / decided, `${name} had ${row.dropped} of ${decided} decided objections dropped as wrong.`, 'its prompt: it raises false alarms', raisedDropped);
    }
    if (row.tools >= 20 && row.failedTools * 4 >= row.tools) {
      add(row, 'tools', row.failedTools / row.tools, `${name}: ${row.failedTools} of ${row.tools} tool calls failed.`, 'the tools it can use and how its prompt names them', failedCall);
    }
  }
  return found
    .sort((a, b) => (b.proposal.row.lost.known ?? 0) - (a.proposal.row.lost.known ?? 0) || b.share - a.share)
    .map((f) => f.proposal);
}
