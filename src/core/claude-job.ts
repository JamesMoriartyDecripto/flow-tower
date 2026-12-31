import type { ClaudeLog, ClaudeRequest, ClaudeTool, ClaudeTurn } from './claude-log';
import { eventMatches, FlowEventSchema } from './events.ts';
import type { ResolvedTower } from './types';
import { isObject, str } from './trace-run.ts';

/** A run as `replaceJobs` of the trace store takes it: the fields of startRun, and those of endRun. */
export interface RecordedRun {
  id: string;
  agent: string;
  phase?: string;
  node?: string;
  model?: string;
  parentId?: string;
  started: number;
  ended?: number;
  outcome?: string;
  promptTokens?: number;
  cachedTokens?: number;
  outputTokens?: number;
}

/** An event as `replaceJobs` takes it: the fields of addEvent. Input and output are texts. */
export interface RecordedEvent {
  id: string;
  runId?: string;
  kind: string;
  name?: string;
  started: number;
  ended: number;
  status?: 'ok' | 'error';
  data?: Record<string, unknown>;
  input?: string;
  output?: string;
}

/** One session of a tool as a job of a tower, in the form `replaceJobs` of the trace store takes. */
export interface RecordedJob {
  source: string;
  project: string | null;
  tower: string;
  job: string;
  runs: RecordedRun[];
  events: RecordedEvent[];
}

export interface ClaudeSubagent {
  id: string;
  type?: string;
  description?: string;
  log: ClaudeLog;
}

type Row = Omit<RecordedEvent, 'id' | 'runId'>;

interface Lane {
  id: string;
  agent: string;
  node?: string;
  parentId?: string;
  phase: (turn: ClaudeTurn) => string | undefined;
}

const TARGET_KEYS = ['file_path', 'notebook_path', 'path', 'url', 'query', 'pattern', 'description', 'command'];
const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

function targetOf(tool: ClaudeTool, cwd: string | undefined): string | undefined {
  const input: Record<string, unknown> = isObject(tool.input) ? tool.input : {};
  const text = TARGET_KEYS.map((key) => str(input[key])).find((v) => v !== undefined);
  if (text === undefined) return undefined;
  const line = text.split('\n')[0];
  return cwd !== undefined && line.startsWith(`${cwd}/`) ? line.slice(cwd.length + 1) : line;
}

function requestRow(r: ClaudeRequest): Row {
  return {
    kind: 'call',
    name: r.model,
    started: r.started,
    ended: r.ended,
    status: 'ok',
    output: r.text,
    data: {
      promptTokens: r.promptTokens,
      cachedTokens: r.cachedTokens,
      outputTokens: r.outputTokens,
      finishReason: r.stopReason === 'max_tokens' ? 'length' : r.stopReason,
    },
  };
}

function toolRow(tool: ClaudeTool, cwd: string | undefined): Row {
  return {
    kind: 'tool',
    name: tool.name,
    input: JSON.stringify(tool.input),
    started: tool.started,
    ended: tool.ended,
    output: tool.output,
    status: tool.failed ? 'error' : tool.done ? 'ok' : undefined,
    data: { target: targetOf(tool, cwd), tone: EDIT_TOOLS.has(tool.name) ? 'edit' : 'read' },
  };
}

function eventsOf(runId: string, agent: string, turn: ClaudeTurn, cwd: string | undefined, asked: boolean): RecordedEvent[] {
  const rows: Row[] = [
    { kind: 'input', name: 'prompt', started: turn.started, ended: turn.started, input: turn.prompt, data: asked ? { who: 'person' } : undefined },
    ...turn.requests.map(requestRow),
    ...turn.tools.map((tool) => toolRow(tool, cwd)),
  ];
  if (turn.report !== undefined) {
    rows.push({ kind: 'report', name: agent, started: turn.ended, ended: turn.ended, output: turn.report });
  }
  return rows.map((row, n) => ({ ...row, id: `${runId}#${n}`, runId }));
}

function outcomeOf(turn: ClaudeTurn, last: boolean): string | undefined {
  if (turn.finished) return 'finish';
  return last ? undefined : 'stopped';
}

const sumOf = (requests: ClaudeRequest[], key: 'promptTokens' | 'cachedTokens' | 'outputTokens') =>
  requests.reduce((total, r) => total + r[key], 0);

function recordLane(session: string, lane: Lane, log: ClaudeLog, cwd: string | undefined) {
  const runs: RecordedRun[] = [];
  const events: RecordedEvent[] = [];
  log.turns.forEach((turn, index) => {
    const id = `${session}/${lane.id}/${index + 1}`;
    const outcome = outcomeOf(turn, index === log.turns.length - 1);
    runs.push({
      id,
      agent: lane.agent,
      phase: lane.phase(turn),
      node: lane.node,
      model: turn.requests.at(-1)?.model,
      parentId: lane.parentId,
      started: turn.started,
      ended: outcome === undefined ? undefined : turn.ended,
      outcome,
      promptTokens: sumOf(turn.requests, 'promptTokens'),
      cachedTokens: sumOf(turn.requests, 'cachedTokens'),
      outputTokens: sumOf(turn.requests, 'outputTokens'),
    });
    events.push(...eventsOf(id, lane.agent, turn, cwd, lane.id === 'main' && turn.origin === 'human'));
  });
  return { runs, events };
}

function mainPhase(turn: ClaudeTurn): string | undefined {
  return turn.origin === 'human' ? turn.prompt.split('\n')[0].slice(0, 80) : turn.origin;
}

function nodeOf(tower: ResolvedTower, agent: string, description?: string): string | undefined {
  const event = FlowEventSchema.parse({ kind: 'agent.start', source: 'claude-code', agent, role: description, message: description });
  const nodes = tower.layers.flatMap((layer) => layer.nodes);
  return nodes.find((node) => eventMatches(node, event))?.key;
}

/** Turns one Claude Code session, its main log and its subagents' logs, into a job of the tower. `outcome` is how the person says it ended. */
export function claudeJob({ session, project, tower, main, subagents, outcome }: {
  session: string;
  project: string;
  tower: ResolvedTower;
  main: ClaudeLog;
  subagents: ClaudeSubagent[];
  outcome?: { ok: boolean; line: string };
}): RecordedJob {
  const spawnedBy = new Map<string, string>();
  const logs = [{ id: 'main', log: main }, ...subagents.map((s) => ({ id: s.id, log: s.log }))];
  for (const { id, log } of logs) {
    log.turns.forEach((turn, index) => {
      for (const tool of turn.tools) {
        if (tool.agentId !== undefined) spawnedBy.set(tool.agentId, `${session}/${id}/${index + 1}`);
      }
    });
  }
  const recorded = [
    recordLane(session, { id: 'main', agent: 'main', node: nodeOf(tower, 'main'), phase: mainPhase }, main, main.cwd),
    ...subagents.map((s) => {
      const agent = s.type ?? 'subagent';
      const lane = { id: s.id, agent, node: nodeOf(tower, agent, s.description), parentId: spawnedBy.get(s.id), phase: () => s.description };
      return recordLane(session, lane, s.log, main.cwd);
    }),
  ];
  const first = main.turns[0];
  const title: RecordedEvent[] = main.title && first
    ? [{ id: `${session}#title`, kind: 'issue', name: main.title, started: first.started, ended: first.started, data: { title: main.title } }]
    : [];
  const lastEnd = Math.max(...logs.flatMap(({ log }) => log.turns.map((turn) => turn.ended)));
  const done: RecordedEvent[] = outcome
    ? [{ id: `${session}#outcome`, kind: 'outcome', name: outcome.line, started: lastEnd, ended: lastEnd, status: outcome.ok ? 'ok' : 'error', data: { who: 'person' } }]
    : [];
  return {
    source: 'claude-code',
    project,
    tower: tower.name,
    job: session,
    runs: recorded.flatMap((r) => r.runs),
    events: [...title, ...recorded.flatMap((r) => r.events), ...done],
  };
}
