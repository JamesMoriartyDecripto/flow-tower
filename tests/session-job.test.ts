import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { readClaudeLog } from '../src/core/claude-log';
import type { SessionLog, SessionRequest, SessionTool, SessionTurn } from '../src/core/session-log';
import { sessionJob, type RecordedEvent, type RecordedRun } from '../src/core/session-job';
import { loadLibrary } from '../src/core/loader';
import { buildJob } from '../src/core/trace-job';
import type { TraceEventRow, TraceRunRow } from '../src/core/trace';
import type { ResolvedTower } from '../src/core/types';

const SESSION = 'sess-7';
const CWD = '/work/app';
const SOURCE = 'codex';

function request(over: Partial<SessionRequest> = {}): SessionRequest {
  return {
    id: 'msg-1',
    model: 'model-x',
    started: 1100,
    ended: 1200,
    stopReason: 'end_turn',
    promptTokens: 10,
    cachedTokens: 0,
    outputTokens: 5,
    text: 'done',
    ...over,
  };
}

function tool(over: Partial<SessionTool> = {}): SessionTool {
  return { id: 'call-1', name: 'Read', input: {}, started: 1150, ended: 1160, done: true, failed: false, output: 'ok', ...over };
}

function turn(over: Partial<SessionTurn> = {}): SessionTurn {
  return {
    started: 1000,
    ended: 1300,
    finished: true,
    prompt: 'fix the parser',
    origin: 'human',
    requests: [request()],
    tools: [],
    ...over,
  };
}

const log = (turns: SessionTurn[], extra: Partial<SessionLog> = {}): SessionLog => ({ turns, ...extra });

let tower: ResolvedTower;

beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ft-session-job-'));
  writeFileSync(join(dir, 'reviewed.tower.yaml'), [
    'name: Reviewed',
    'layers:',
    '  - id: top',
    '    title: Top',
    '    nodes:',
    '      - { id: lead, match: ["agent:main"] }',
    '  - id: bottom',
    '    title: Bottom',
    '    nodes:',
    '      - { id: review, match: ["agent:code-reviewer"] }',
    '',
  ].join('\n'));
  tower = (await loadLibrary([dir])).workspace.towers['reviewed.tower.yaml'];
});

describe('sessionJob', () => {
  it('names runs and events by session, lane and turn number', () => {
    const job = sessionJob({ source: 'claude-code', session: SESSION, project: 'app', tower, main: log([turn({ tools: [tool()] })]), subagents: [] });
    expect(job).toMatchObject({ source: 'claude-code', project: 'app', tower: 'Reviewed', job: SESSION });
    expect(job.runs.map((r) => r.id)).toEqual([`${SESSION}/main/1`]);
    expect(job.events.map((e) => [e.id, e.runId, e.kind])).toEqual([
      [`${SESSION}/main/1#0`, `${SESSION}/main/1`, 'input'],
      [`${SESSION}/main/1#1`, `${SESSION}/main/1`, 'call'],
      [`${SESSION}/main/1#2`, `${SESSION}/main/1`, 'tool'],
    ]);
  });

  it('gives a turn with no prompt no input event', () => {
    const job = sessionJob({ source: SOURCE, session: SESSION, project: 'app', tower, main: log([turn({ prompt: '', origin: 'codex' })]), subagents: [] });
    expect(job.events.filter((e) => e.kind === 'input')).toEqual([]);
    expect(job.runs).toHaveLength(1);
  });

  it('gives the job the source it is given', () => {
    const job = sessionJob({ source: SOURCE, session: SESSION, project: 'app', tower, main: log([turn()]), subagents: [] });
    expect(job.source).toBe(SOURCE);
  });

  it('gives main the node that matches agent main, and a subagent the node of its type, or none', () => {
    const sub = (id: string, type: string) => ({ id, type, log: log([turn({ prompt: 'check it' })]) });
    const job = sessionJob({ source: 'claude-code', session: SESSION, project: 'app', tower, main: log([turn()]), subagents: [sub('a1', 'code-reviewer'), sub('a2', 'planner')] });
    const byId = Object.fromEntries(job.runs.map((r) => [r.id, r]));
    expect(byId[`${SESSION}/main/1`].node).toBe('top.lead');
    expect(byId[`${SESSION}/a1/1`]).toMatchObject({ node: 'bottom.review', agent: 'code-reviewer' });
    expect(byId[`${SESSION}/a2/1`]).toMatchObject({ node: undefined, agent: 'planner' });
  });

  it('makes the subagent run a child of the run whose tool started it', () => {
    const main = log([turn({ tools: [tool({ name: 'Agent', agentId: 'a1' })] })]);
    const job = sessionJob({ source: 'claude-code', session: SESSION, project: 'app', tower, main, subagents: [{ id: 'a1', type: 'code-reviewer', log: log([turn()]) }] });
    expect(job.runs.find((r) => r.id === `${SESSION}/a1/1`)?.parentId).toBe(`${SESSION}/main/1`);
  });

  it('gives a subagent no tool call names the last turn of its parent that started by its start, or none', () => {
    const main = log([turn({ started: 1000 }), turn({ started: 2000 })]);
    const subagents = [
      { id: 'a1', type: 'planner', parent: { id: 'main', at: 2500 }, log: log([turn({ started: 1000 }), turn({ started: 1300 })]) },
      { id: 'a2', type: 'planner', parent: { id: 'a1', at: 1200 }, log: log([turn()]) },
      { id: 'a3', type: 'planner', parent: { id: 'main', at: 500 }, log: log([turn()]) },
    ];
    const job = sessionJob({ source: 'claude-code', session: SESSION, project: 'app', tower, main, subagents });
    const parentOf = (id: string) => job.runs.find((r) => r.id === `${SESSION}/${id}/1`)?.parentId;
    expect(parentOf('a1')).toBe(`${SESSION}/main/2`);
    expect(parentOf('a2')).toBe(`${SESSION}/a1/1`);
    expect(parentOf('a3')).toBeUndefined();
  });

  it('leaves an unfinished last turn with no end and no outcome', () => {
    const open = turn({ finished: false, ended: 1400, requests: [request({ stopReason: 'tool_use' })] });
    const [run] = sessionJob({ source: 'claude-code', session: SESSION, project: 'app', tower, main: log([open]), subagents: [] }).runs;
    expect(run).toMatchObject({ started: 1000, ended: undefined, outcome: undefined });
  });

  it('marks an unfinished turn that a later turn follows as stopped, and keeps its end', () => {
    const cut = turn({ finished: false, ended: 1400, requests: [request({ stopReason: 'tool_use' })] });
    const next = turn({ started: 2000, ended: 2500, prompt: 'try again' });
    const [first, second] = sessionJob({ source: 'claude-code', session: SESSION, project: 'app', tower, main: log([cut, next]), subagents: [] }).runs;
    expect(first).toMatchObject({ ended: 1400, outcome: 'stopped' });
    expect(second).toMatchObject({ ended: 2500, outcome: 'finish' });
  });

  it('sums the tokens of the requests of a turn, and writes no cost when no request has one', () => {
    const two = turn({ requests: [
      request({ id: 'm1', promptTokens: 10, cachedTokens: 4, outputTokens: 5 }),
      request({ id: 'm2', promptTokens: 20, cachedTokens: 6, outputTokens: 7 }),
    ] });
    const job = sessionJob({ source: 'claude-code', session: SESSION, project: 'app', tower, main: log([two]), subagents: [] });
    expect(job.runs[0]).toMatchObject({ promptTokens: 30, cachedTokens: 10, outputTokens: 12, model: 'model-x' });
    expect(job.runs[0].cost).toBeUndefined();
  });

  it('makes a file under the folder relative to it, and a Write an edit', () => {
    const write = tool({ name: 'Write', input: { file_path: `${CWD}/src/a.ts`, content: 'x' } });
    const read = tool({ id: 'call-2', name: 'Read', input: { file_path: '/etc/hosts' } });
    const job = sessionJob({ source: 'claude-code', session: SESSION, project: 'app', tower, main: log([turn({ tools: [write, read] })], { cwd: CWD }), subagents: [] });
    const tools = job.events.filter((e) => e.kind === 'tool');
    expect(tools[0].data).toEqual({ target: 'src/a.ts', tone: 'edit' });
    expect(tools[1].data).toEqual({ target: '/etc/hosts', tone: 'read' });
  });

  it('gives the title as an issue event without a run, and the prompt as the phase of main', () => {
    const job = sessionJob({ source: 'claude-code', session: SESSION, project: 'app', tower, main: log([turn()], { title: 'Parser fails' }), subagents: [] });
    const title = job.events.find((e) => e.kind === 'issue');
    expect(title).toEqual({ id: `${SESSION}#title`, kind: 'issue', name: 'Parser fails', started: 1000, ended: 1000, data: { title: 'Parser fails' } });
    expect(title).not.toHaveProperty('runId');
    expect(job.runs[0].phase).toBe('fix the parser');
  });

  it('finishes each turn of a subagent that hands back, with its report', () => {
    const handback = (id: string, message: string) => JSON.stringify({
      type: 'assistant', timestamp: '2030-01-01T10:00:05.000Z',
      message: { id, model: 'model-x', stop_reason: 'tool_use', usage: {}, content: [{ type: 'tool_use', id: `h-${id}`, name: 'SubagentHandback', input: { message } }] },
    });
    const handbackResult = (id: string) => JSON.stringify({
      type: 'user', timestamp: '2030-01-01T10:00:06.000Z',
      message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `h-${id}`, content: 'ok', is_error: false }] },
    });
    const prompt = (time: string, text: string) => JSON.stringify({
      type: 'user', timestamp: `2030-01-01T${time}Z`, origin: { kind: 'human' }, message: { role: 'user', content: text },
    });
    const subLog = readClaudeLog([
      prompt('10:00:00.000', 'check the cart'), handback('m1', 'Cart ok'), handbackResult('m1'),
      prompt('10:01:00.000', 'check the tax'), handback('m2', 'Tax ok'), handbackResult('m2'),
    ].join('\n'));
    const job = sessionJob({ source: 'claude-code', session: SESSION, project: 'app', tower, main: log([turn()]), subagents: [{ id: 'a1', type: 'code-reviewer', log: subLog }] });
    const runs = job.runs.filter((r) => r.id.startsWith(`${SESSION}/a1/`));
    expect(runs.map((r) => r.outcome)).toEqual(['finish', 'finish']);
    expect(runs.every((r) => r.ended !== undefined)).toBe(true);
    const reports = job.events.filter((e) => e.kind === 'report' && e.runId?.startsWith(`${SESSION}/a1/`));
    expect(reports.map((e) => e.output)).toEqual(['Cart ok', 'Tax ok']);
  });

  it('adds the outcome as a person event at the end of the last turn of any lane', () => {
    const sub = { id: 'a1', type: 'code-reviewer', log: log([turn({ started: 1500, ended: 1900 })]) };
    const job = sessionJob({ source: 'claude-code', session: SESSION, project: 'app', tower, main: log([turn()]), subagents: [sub], outcome: { ok: true, line: 'Parser fixed' } });
    expect(job.events.find((e) => e.kind === 'outcome')).toEqual({
      id: `${SESSION}#outcome`, kind: 'outcome', name: 'Parser fixed', started: 1900, ended: 1900, status: 'ok', data: { who: 'person' },
    });
  });

  it('marks the input of a human turn in the main log as asked by a person, and not a subagent turn', () => {
    const sub = { id: 'a1', type: 'code-reviewer', log: log([turn({ prompt: 'check it' })]) };
    const job = sessionJob({ source: 'claude-code', session: SESSION, project: 'app', tower, main: log([turn()]), subagents: [sub] });
    const input = (runId: string) => job.events.find((e) => e.kind === 'input' && e.runId === runId);
    expect(input(`${SESSION}/main/1`)?.data).toEqual({ who: 'person' });
    expect(input(`${SESSION}/a1/1`)?.data).toBeUndefined();
  });

  it('marks a failed outcome as an error and adds none without one', () => {
    const failed = sessionJob({ source: 'claude-code', session: SESSION, project: 'app', tower, main: log([turn()]), subagents: [], outcome: { ok: false, line: 'Build broke' } });
    expect(failed.events.find((e) => e.kind === 'outcome')).toMatchObject({ name: 'Build broke', status: 'error' });
    const plain = sessionJob({ source: 'claude-code', session: SESSION, project: 'app', tower, main: log([turn()]), subagents: [] });
    expect(plain.events.some((e) => e.kind === 'outcome')).toBe(false);
  });

  it('feeds buildJob a job with its title, its tower and the files it edited', () => {
    const write = tool({ name: 'Write', input: { file_path: `${CWD}/src/a.ts` } });
    const job = sessionJob({ source: 'claude-code', session: SESSION, project: 'app', tower, main: log([turn({ tools: [write] })], { cwd: CWD, title: 'Parser fails' }), subagents: [] });
    const runRows: TraceRunRow[] = job.runs.map(runRow);
    const eventRows: TraceEventRow[] = job.events.map(eventRow);
    const built = buildJob({ source: 'claude-code', project: 'app', job: SESSION }, runRows, eventRows);
    expect(built.title).toBe('Parser fails');
    expect(built.tower).toBe('Reviewed');
    expect(built.phases[0].events[0].run?.files).toEqual(['src/a.ts']);
  });

  it('sums the requests of a turn into its tokens and cost, with a cost on each request event', () => {
    const paid = turn({ requests: [
      request({ id: 'm1', promptTokens: 10, cachedTokens: 4, outputTokens: 5, cost: 0.25 }),
      request({ id: 'm2', promptTokens: 20, cachedTokens: 6, outputTokens: 7, cost: 0.5 }),
    ] });
    const job = sessionJob({ source: SOURCE, session: SESSION, project: 'app', tower, main: log([paid]), subagents: [] });
    expect(job.runs[0]).toMatchObject({ promptTokens: 30, cachedTokens: 10, outputTokens: 12, cost: 0.75 });
    const calls = job.events.filter((e) => e.kind === 'call');
    expect(calls.map((e) => e.data?.cost)).toEqual([0.25, 0.5]);
  });

  it('leaves the cost of the run undefined when one request has none, and sums its tokens', () => {
    const partial = turn({ requests: [
      request({ id: 'm1', promptTokens: 10, cachedTokens: 4, outputTokens: 5, cost: 0.25 }),
      request({ id: 'm2', promptTokens: 20, cachedTokens: 6, outputTokens: 7 }),
    ] });
    const job = sessionJob({ source: SOURCE, session: SESSION, project: 'app', tower, main: log([partial]), subagents: [] });
    expect(job.runs[0]).toMatchObject({ promptTokens: 30, cachedTokens: 10, outputTokens: 12 });
    expect(job.runs[0].cost).toBeUndefined();
    const calls = job.events.filter((e) => e.kind === 'call');
    expect(calls[1].data).not.toHaveProperty('cost');
  });

  it('takes the totals of a turn over the sum of its requests', () => {
    const totaled = turn({
      requests: [request({ id: 'm1', promptTokens: 10, cachedTokens: 4, outputTokens: 5 })],
      totals: { promptTokens: 100, cachedTokens: 40, outputTokens: 50, cost: 1.5 },
    });
    const job = sessionJob({ source: SOURCE, session: SESSION, project: 'app', tower, main: log([totaled]), subagents: [] });
    expect(job.runs[0]).toMatchObject({ promptTokens: 100, cachedTokens: 40, outputTokens: 50, cost: 1.5 });
  });

  it('leaves the figures of a turn without requests and without totals undefined', () => {
    const bare = turn({ requests: [] });
    const job = sessionJob({ source: SOURCE, session: SESSION, project: 'app', tower, main: log([bare]), subagents: [] });
    expect(job.runs[0]).toMatchObject({ promptTokens: undefined, cachedTokens: undefined, outputTokens: undefined, cost: undefined });
  });

  it('stops a last turn that the program says was stopped, with its end', () => {
    const halted = turn({ finished: false, stopped: true, ended: 1400 });
    const [run] = sessionJob({ source: SOURCE, session: SESSION, project: 'app', tower, main: log([halted]), subagents: [] }).runs;
    expect(run).toMatchObject({ ended: 1400, outcome: 'stopped' });
  });

  it('sums the counted requests of a turn and leaves out a failed request that has no figures', () => {
    const lost = turn({ requests: [
      request({ id: 'm1', promptTokens: 10, cachedTokens: 4, outputTokens: 5, cost: 0.25 }),
      request({ id: 'm2', promptTokens: 20, cachedTokens: 6, outputTokens: 7, cost: 0.5 }),
      request({ id: 'm3', stopReason: 'error', failed: true, promptTokens: undefined, cachedTokens: undefined, outputTokens: undefined, cost: undefined }),
    ] });
    const job = sessionJob({ source: SOURCE, session: SESSION, project: 'app', tower, main: log([lost]), subagents: [] });
    expect(job.runs[0]).toMatchObject({ promptTokens: 30, cachedTokens: 10, outputTokens: 12, cost: 0.75 });
  });

  it('leaves the figures of a turn with only failed requests without figures undefined', () => {
    const lost = turn({ requests: [
      request({ id: 'm1', stopReason: 'aborted', failed: true, promptTokens: undefined, cachedTokens: undefined, outputTokens: undefined, cost: undefined }),
    ] });
    const job = sessionJob({ source: SOURCE, session: SESSION, project: 'app', tower, main: log([lost]), subagents: [] });
    expect(job.runs[0]).toMatchObject({ promptTokens: undefined, cachedTokens: undefined, outputTokens: undefined, cost: undefined });
  });

  it('sums a failed request that has tokens, and marks its event as an error', () => {
    const failed = turn({ requests: [
      request({ id: 'm1', promptTokens: 10, cachedTokens: 4, outputTokens: 5 }),
      request({ id: 'm2', stopReason: 'error', failed: true, promptTokens: 20, cachedTokens: 6, outputTokens: 7 }),
    ] });
    const job = sessionJob({ source: SOURCE, session: SESSION, project: 'app', tower, main: log([failed]), subagents: [] });
    expect(job.runs[0]).toMatchObject({ promptTokens: 30, cachedTokens: 10, outputTokens: 12 });
    const calls = job.events.filter((e) => e.kind === 'call');
    expect(calls.map((e) => e.status)).toEqual(['ok', 'error']);
  });
});

describe('sessionJob matches a subagent by the description of its call', () => {
  let shop: ResolvedTower;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ft-session-job-shop-'));
    writeFileSync(join(dir, 'shop.tower.yaml'), [
      'name: Shop',
      'layers:',
      '  - id: top',
      '    title: Top',
      '    nodes:',
      '      - { id: cart, match: ["role:shop*review*"] }',
      '',
    ].join('\n'));
    shop = (await loadLibrary([dir])).workspace.towers['shop.tower.yaml'];
  });

  const subagent = (description: string) => ({ id: 'a1', type: 'general-purpose', description, log: log([turn()]) });
  const nodeOfSub = (description: string) =>
    sessionJob({ source: 'claude-code', session: SESSION, project: 'app', tower: shop, main: log([turn()]), subagents: [subagent(description)] })
      .runs.find((r) => r.id === `${SESSION}/a1/1`)?.node;

  it('finds the node whose role pattern matches the description', () => {
    expect(nodeOfSub('shop cart review')).toBe('top.cart');
  });

  it('finds no node for a subagent whose description another role names', () => {
    expect(nodeOfSub('tax audit')).toBeUndefined();
  });
});

function runRow(r: RecordedRun): TraceRunRow {
  return {
    id: r.id, source: 'claude-code', tower: 'Reviewed', project: 'app', job: SESSION, phase: r.phase ?? null, agent: r.agent,
    model: r.model ?? null, node: r.node ?? null, commitSha: null, parentId: r.parentId ?? null, configHash: null,
    started: r.started, ended: r.ended ?? null, outcome: r.outcome ?? null, mode: null, cost: null,
    promptTokens: r.promptTokens ?? null, cachedTokens: r.cachedTokens ?? null, outputTokens: r.outputTokens ?? null,
  };
}

function eventRow(e: RecordedEvent): TraceEventRow {
  return {
    id: e.id, source: 'claude-code', tower: 'Reviewed', runId: e.runId ?? null, project: 'app', job: SESSION, phase: null,
    kind: e.kind, name: e.name ?? null, started: e.started, ended: e.ended, status: e.status ?? null, data: e.data ?? null,
    input: null, output: null,
  };
}
