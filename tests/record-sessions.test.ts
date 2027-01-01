import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { importSqlite } from '../src/server/history/db';
import { NOW, at, lines, recordHelpers, storedJob } from './fixtures/record-cli';

const root = mkdtempSync(join(tmpdir(), 'flow-tower-sessions-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const { caseFolders, flow } = recordHelpers(root);

/** A Codex session: one turn with a failing command, the prompt, and one request with tokens but no cost. */
const codexLog = () => lines([
  { timestamp: at(0), type: 'session_meta', payload: { cwd: '/work/app' } },
  { timestamp: at(1), type: 'event_msg', payload: { type: 'task_started', turn_id: 't1' } },
  { timestamp: at(1.5), type: 'turn_context', payload: { turn_id: 't1', model: 'model-a' } },
  { timestamp: at(2), type: 'event_msg', payload: { type: 'item_completed', turn_id: 't1', item: { type: 'UserMessage', id: 'u1', content: [{ type: 'text', text: 'Fix the parser' }] } } },
  { timestamp: at(3), type: 'event_msg', payload: { type: 'item_completed', turn_id: 't1', item: { type: 'CommandExecution', id: 'c1', command: ['npm', 'test'], status: 'completed', exit_code: 1, aggregated_output: 'fail' } } },
  { timestamp: at(4), type: 'token_usage_record', payload: { turn_id: 't1', response_id: 'resp_1', model: 'model-a', usage: { input_tokens: 100, cached_input_tokens: 40, output_tokens: 20 } } },
  { timestamp: at(5), type: 'event_msg', payload: { type: 'task_complete', turn_id: 't1', last_agent_message: 'Parser fixed.' } },
]);

/** A Pi session: one turn, a failing bash call, two requests, each with tokens and the provider's cost. */
const piLog = () => lines([
  { type: 'session', cwd: '/work/app' },
  { type: 'message', timestamp: at(0), message: { role: 'user', content: 'Fix the parser' } },
  { type: 'message', timestamp: at(1), message: { role: 'assistant', model: 'model-a', responseId: 'resp_1', stopReason: 'toolUse',
    usage: { input: 100, cacheRead: 40, cacheWrite: 10, output: 20, totalTokens: 170, cost: { total: 0.002, totalFromProvider: true } },
    content: [{ type: 'toolCall', id: 'call_1', name: 'bash', arguments: { command: 'npm test' } }] } },
  { type: 'message', timestamp: at(2), message: { role: 'toolResult', toolCallId: 'call_1', isError: true, durationMs: 500, content: [{ type: 'text', text: 'exit 1' }] } },
  { type: 'message', timestamp: at(3), message: { role: 'assistant', model: 'model-a', responseId: 'resp_2', stopReason: 'stop',
    usage: { input: 80, output: 30, totalTokens: 110, cost: { total: 0.004, totalFromProvider: true } },
    content: [{ type: 'text', text: 'Parser fixed.' }] } },
]);

/** Writes a Pi session as JSON lines at `path`, making its folders. */
function writePi(path: string, rows: object[]) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, lines(rows));
}

/** A Pi session `lead` with a subagent, and a fork of that subagent which copies its prompt and answer. */
function piTree(dir: string) {
  const main = join(dir, 'lead.jsonl');
  const child = join(dir, 'lead', 'run-1', 'run-0', 'session.jsonl');
  const fork = join(dir, 'lead', 'run-1', 'forks', 'pi-fork', 'review.jsonl');
  writePi(main, [
    { type: 'session', id: 'pi-lead', timestamp: at(0), cwd: '/work/app' },
    { type: 'session_info', name: 'Parser work' },
    { type: 'message', id: 'm1', timestamp: at(0), message: { role: 'user', content: 'Fix the parser' } },
    { type: 'message', id: 'm2', timestamp: at(1), message: { role: 'assistant', model: 'model-a', responseId: 'resp_1', stopReason: 'stop', content: [{ type: 'text', text: 'Delegating' }] } },
  ]);
  writePi(child, [
    { type: 'session', id: 'pi-child', timestamp: at(1.5), cwd: '/work/app', parentSession: main },
    { type: 'message', id: 'm3', timestamp: at(2), message: { role: 'user', content: 'Check the parser' } },
    { type: 'message', id: 'm4', timestamp: at(3), message: { role: 'assistant', model: 'model-a', responseId: 'resp_3', stopReason: 'stop', content: [{ type: 'text', text: 'Checked' }] } },
  ]);
  writePi(fork, [
    { type: 'session', id: 'pi-fork', timestamp: at(3.5), cwd: '/work/app', parentSession: child },
    { type: 'message', id: 'm3', timestamp: at(2), message: { role: 'user', content: 'Check the parser' } },
    { type: 'message', id: 'm4', timestamp: at(3), message: { role: 'assistant', model: 'model-a', responseId: 'resp_3', stopReason: 'stop', content: [{ type: 'text', text: 'Checked' }] } },
    { type: 'message', id: 'm5', timestamp: at(4), message: { role: 'user', content: 'Check the tests' } },
    { type: 'message', id: 'm6', timestamp: at(5), message: { role: 'assistant', model: 'model-a', responseId: 'resp_5', stopReason: 'stop', content: [{ type: 'text', text: 'Tests pass' }] } },
  ]);
  return main;
}

/** A Hermes home with a state.db: one session, a prompt, a terminal call that succeeds, and a final answer. Recent times. */
async function hermesHome(dir: string): Promise<string> {
  const home = join(dir, 'hermes');
  mkdirSync(home, { recursive: true });
  const sqlite = await importSqlite();
  if (!sqlite) throw new Error('node:sqlite is not available');
  const db = new sqlite.DatabaseSync(join(home, 'state.db'));
  const base = NOW / 1000;
  db.exec(`
    CREATE TABLE sessions (id TEXT PRIMARY KEY, model TEXT, parent_session_id TEXT, title TEXT, cwd TEXT, started_at REAL,
      ended_at REAL, input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER, cache_write_tokens INTEGER,
      actual_cost_usd REAL, estimated_cost_usd REAL);
    CREATE TABLE messages (id INTEGER PRIMARY KEY, session_id TEXT, role TEXT, content TEXT, tool_call_id TEXT,
      tool_calls TEXT, tool_name TEXT, timestamp REAL, finish_reason TEXT, display_kind TEXT, _compressed_summary INTEGER);
    INSERT INTO sessions (id, model, parent_session_id, title, cwd, started_at, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, actual_cost_usd)
      VALUES ('hs1', 'model-a', NULL, 'Parser', '/work/app', ${base}, 100, 30, 40, 10, 0.002);
    INSERT INTO messages (id, session_id, role, content, tool_call_id, tool_calls, timestamp, finish_reason) VALUES
      (1, 'hs1', 'user', 'Fix the parser', NULL, NULL, ${base + 10}, NULL),
      (2, 'hs1', 'assistant', '', NULL, '[{"id":"call_1","function":{"name":"terminal","arguments":"{}"}}]', ${base + 11}, 'tool_calls'),
      (3, 'hs1', 'tool', '{"exit_code": 0, "output": "ok"}', 'call_1', NULL, ${base + 11.5}, NULL),
      (4, 'hs1', 'assistant', 'Parser fixed.', NULL, NULL, ${base + 12}, 'stop');
  `);
  db.close();
  return home;
}

describe('record codex, pi and hermes (#588)', () => {
  it('keeps a Codex session under its source, with its tool calls and tokens, and names the missing cost', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const file = join(dir, 'rollout.jsonl');
    writeFileSync(file, codexLog());
    const r = flow(home, ['codex', file, '--tower', join(dir, 'towers', 'reviewed.tower.yaml')]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('recorded rollout: 1 runs, 1 tool calls (1 failed), tower "Reviewed"\n');
    expect(r.stdout).toContain('  not in the session: cost\n');
    const { runs, events } = await storedJob(home, 'rollout', 'app', 'codex');
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ agent: 'main', prompt_tokens: 100, cached_tokens: 40, output_tokens: 20, cost: null });
    expect(events.filter((e: { kind: string }) => e.kind === 'tool')).toHaveLength(1);
  });

  it('keeps a Pi session under its source with its cost, and names no missing figure', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const file = join(dir, 'session-pi.jsonl');
    writeFileSync(file, piLog());
    const r = flow(home, ['pi', file, '--tower', join(dir, 'towers', 'reviewed.tower.yaml')]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('recorded session-pi: 1 runs, 1 tool calls (1 failed), tower "Reviewed"\n');
    expect(r.stdout).not.toContain('not in the session');
    const { runs } = await storedJob(home, 'session-pi', 'app', 'pi');
    expect(runs[0]).toMatchObject({ prompt_tokens: 230, cached_tokens: 40, output_tokens: 50 });
    expect(runs[0].cost).toBeCloseTo(0.006);
  });

  it('keeps the same rows when a Pi session is recorded twice', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const file = join(dir, 'session-pi.jsonl');
    writeFileSync(file, piLog());
    const args = ['pi', file, '--tower', join(dir, 'towers', 'reviewed.tower.yaml')];
    expect(flow(home, args).status).toBe(0);
    const first = await storedJob(home, 'session-pi', 'app', 'pi');
    expect(flow(home, args).status).toBe(0);
    const second = await storedJob(home, 'session-pi', 'app', 'pi');
    expect(second.runs).toHaveLength(1);
    expect(second.events).toHaveLength(first.events.length);
  });

  it('records a Pi session with its subagents, a fork of one of them, and the copied prompt once', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const file = piTree(dir);
    const r = flow(home, ['pi', file, '--tower', join(dir, 'towers', 'reviewed.tower.yaml')]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('recorded Parser work: 3 runs, 0 tool calls (0 failed), tower "Reviewed"\n');
    const { runs, events } = await storedJob(home, 'pi-lead', 'app', 'pi');
    expect(runs).toHaveLength(3);
    expect(runs).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'pi-lead/main/1', agent: 'main' }),
      expect.objectContaining({ id: 'pi-lead/pi-child/1', agent: 'subagent', parent_id: 'pi-lead/main/1' }),
      expect.objectContaining({ id: 'pi-lead/pi-fork/1', agent: 'subagent', parent_id: 'pi-lead/pi-child/1' }),
    ]));
    const prompts = events.filter((e: { kind: string }) => e.kind === 'input').map((e: { input: string }) => e.input).sort();
    expect(prompts).toEqual(['Check the parser', 'Check the tests', 'Fix the parser']);
  });

  it('ties a subagent started by the second of two same-named subagents to that one, not the first', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const main = join(dir, 'lead.jsonl');
    const a = join(dir, 'lead', 'run-1', 'run-0', 'session.jsonl');
    const b = join(dir, 'lead', 'run-2', 'run-0', 'session.jsonl');
    const c = join(dir, 'lead', 'run-3', 'run-0', 'session.jsonl');
    writePi(main, [
      { type: 'session', id: 'pi-lead', timestamp: at(0), cwd: '/work/app' },
      { type: 'message', id: 'm1', timestamp: at(0), message: { role: 'user', content: 'Fix the parser' } },
      { type: 'message', id: 'm2', timestamp: at(1), message: { role: 'assistant', model: 'model-a', responseId: 'resp_1', stopReason: 'stop', content: [{ type: 'text', text: 'Delegating' }] } },
    ]);
    writePi(a, [
      { type: 'session', id: 'pi-a', timestamp: at(1.1), cwd: '/work/app', parentSession: main },
      { type: 'message', id: 'a1', timestamp: at(1.2), message: { role: 'user', content: 'Check A' } },
    ]);
    writePi(b, [
      { type: 'session', id: 'pi-b', timestamp: at(1.3), cwd: '/work/app', parentSession: main },
      { type: 'message', id: 'b1', timestamp: at(1.4), message: { role: 'user', content: 'Check B' } },
    ]);
    writePi(c, [
      { type: 'session', id: 'pi-c', timestamp: at(1.5), cwd: '/work/app', parentSession: b },
      { type: 'message', id: 'c1', timestamp: at(1.6), message: { role: 'user', content: 'Check C' } },
    ]);
    const r = flow(home, ['pi', main, '--tower', join(dir, 'towers', 'reviewed.tower.yaml')]);
    expect(r.status).toBe(0);
    const { runs } = await storedJob(home, 'pi-lead', 'app', 'pi');
    expect(runs).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'pi-lead/pi-a/1', parent_id: 'pi-lead/main/1' }),
      expect.objectContaining({ id: 'pi-lead/pi-b/1', parent_id: 'pi-lead/main/1' }),
      expect.objectContaining({ id: 'pi-lead/pi-c/1', parent_id: 'pi-lead/pi-b/1' }),
    ]));
  });

  it('gives no parent to a subagent whose parent path moved and whose parent name fits two files', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const moved = join('/elsewhere', basename(dir));
    const main = join(dir, 'lead.jsonl');
    const a = join(dir, 'lead', 'run-1', 'run-0', 'session.jsonl');
    const b = join(dir, 'lead', 'run-2', 'run-0', 'session.jsonl');
    const c = join(dir, 'lead', 'run-3', 'run-0', 'session.jsonl');
    writePi(main, [
      { type: 'session', id: 'pi-lead', timestamp: at(0), cwd: '/work/app' },
      { type: 'message', id: 'm1', timestamp: at(0), message: { role: 'user', content: 'Fix the parser' } },
      { type: 'message', id: 'm2', timestamp: at(1), message: { role: 'assistant', model: 'model-a', responseId: 'resp_1', stopReason: 'stop', content: [{ type: 'text', text: 'Delegating' }] } },
    ]);
    writePi(a, [
      { type: 'session', id: 'pi-a', timestamp: at(1.1), cwd: '/work/app', parentSession: join(moved, 'lead.jsonl') },
      { type: 'message', id: 'a1', timestamp: at(1.2), message: { role: 'user', content: 'Check A' } },
    ]);
    writePi(b, [
      { type: 'session', id: 'pi-b', timestamp: at(1.3), cwd: '/work/app', parentSession: join(moved, 'lead.jsonl') },
      { type: 'message', id: 'b1', timestamp: at(1.4), message: { role: 'user', content: 'Check B' } },
    ]);
    writePi(c, [
      { type: 'session', id: 'pi-c', timestamp: at(1.5), cwd: '/work/app', parentSession: join(moved, 'lead', 'run-1', 'run-0', 'session.jsonl') },
      { type: 'message', id: 'c1', timestamp: at(1.6), message: { role: 'user', content: 'Check C' } },
    ]);
    const r = flow(home, ['pi', main, '--tower', join(dir, 'towers', 'reviewed.tower.yaml')]);
    expect(r.status).toBe(0);
    const { runs } = await storedJob(home, 'pi-lead', 'app', 'pi');
    expect(runs).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'pi-lead/pi-a/1', parent_id: 'pi-lead/main/1' }),
      expect.objectContaining({ id: 'pi-lead/pi-b/1', parent_id: 'pi-lead/main/1' }),
    ]));
    expect(runs.find((run: { id: string }) => run.id === 'pi-lead/pi-c/1')?.parent_id ?? null).toBeNull();
  });

  it('records a Codex session with the subagents it started, one on the day after, each under its parent', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const sessions = join(dir, 'sessions');
    const file = join(sessions, '2030', '01', '01', 'rollout-2030-01-01T10-00-00-cx-main.jsonl');
    writePi(file, [
      { ordinal: 0, timestamp: at(0), type: 'session_meta', payload: { id: 'cx-main', cwd: '/work/app' } },
      { ordinal: 1, timestamp: at(1), type: 'event_msg', payload: { type: 'task_started', turn_id: 't1' } },
      { ordinal: 2, timestamp: at(2), type: 'event_msg', payload: { type: 'item_completed', turn_id: 't1', item: { type: 'UserMessage', id: 'u1', content: [{ type: 'text', text: 'Fix the parser' }] } } },
      { ordinal: 3, timestamp: at(3), type: 'event_msg', payload: { type: 'item_completed', turn_id: 't1', item: { type: 'SubAgentActivity', id: 'sa-1', kind: 'started', agent_thread_id: 'ag-1', agent_path: '/root/cart' } } },
      { ordinal: 4, timestamp: at(6), type: 'event_msg', payload: { type: 'item_completed', turn_id: 't1', item: { type: 'SubAgentActivity', id: 'sa-2', kind: 'completed', agent_thread_id: 'ag-1', agent_path: '/root/cart' } } },
      { ordinal: 5, timestamp: at(7), type: 'event_msg', payload: { type: 'task_complete', turn_id: 't1', last_agent_message: 'Parser fixed.' } },
    ]);
    writePi(join(sessions, '2030', '01', '02', 'rollout-2030-01-02T09-00-00-ag-1.jsonl'), [
      { ordinal: 0, timestamp: at(3.5), type: 'session_meta', payload: { id: 'ag-1', cwd: '/work/app', parent_thread_id: 'cx-main', agent_path: '/root/cart', agent_role: 'reviewer', subagent_history_start_ordinal: 5 } },
      { ordinal: 1, timestamp: at(1), type: 'event_msg', payload: { type: 'task_started', turn_id: 't1' } },
      { ordinal: 2, timestamp: at(2), type: 'event_msg', payload: { type: 'item_completed', turn_id: 't1', item: { type: 'UserMessage', id: 'u1', content: [{ type: 'text', text: 'Fix the parser' }] } } },
      { ordinal: 3, timestamp: at(3), type: 'event_msg', payload: { type: 'item_completed', turn_id: 't1', item: { type: 'SubAgentActivity', id: 'sa-1', kind: 'started', agent_thread_id: 'ag-1', agent_path: '/root/cart' } } },
      { ordinal: 4, timestamp: at(3.2), type: 'event_msg', payload: { type: 'turn_aborted', turn_id: 't1' } },
      { ordinal: 5, timestamp: at(4), type: 'event_msg', payload: { type: 'task_started', turn_id: 't2' } },
      { ordinal: 6, timestamp: at(4.5), type: 'event_msg', payload: { type: 'item_completed', turn_id: 't2', item: { type: 'SubAgentActivity', id: 'sa-2', kind: 'started', agent_thread_id: 'ag-2', agent_path: '/root/cart/lint' } } },
      { ordinal: 7, timestamp: at(5), type: 'event_msg', payload: { type: 'task_complete', turn_id: 't2', last_agent_message: 'Reviewed' } },
    ]);
    writePi(join(sessions, '2030', '01', '01', 'rollout-2030-01-01T09-00-00-ag-2.jsonl'), [
      { ordinal: 0, timestamp: at(4.6), type: 'session_meta', payload: { id: 'ag-2', cwd: '/work/app', parent_thread_id: 'ag-1', agent_path: '/root/cart/lint', agent_role: null, subagent_history_start_ordinal: 2 } },
      { ordinal: 1, timestamp: at(4), type: 'event_msg', payload: { type: 'task_started', turn_id: 't-old' } },
      { ordinal: 2, timestamp: at(5), type: 'event_msg', payload: { type: 'task_started', turn_id: 't3' } },
      { ordinal: 3, timestamp: at(5.5), type: 'event_msg', payload: { type: 'task_complete', turn_id: 't3', last_agent_message: 'Lint ok' } },
    ]);
    const r = flow(home, ['codex', file, '--tower', join(dir, 'towers', 'reviewed.tower.yaml')]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('recorded cx-main: 3 runs, 2 tool calls (0 failed), tower "Reviewed"\n');
    const { runs, events } = await storedJob(home, 'cx-main', 'app', 'codex');
    expect(runs).toHaveLength(3);
    expect(runs).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'cx-main/main/1', agent: 'main' }),
      expect.objectContaining({ id: 'cx-main/ag-1/1', agent: 'reviewer', parent_id: 'cx-main/main/1' }),
      expect.objectContaining({ id: 'cx-main/ag-2/1', agent: 'subagent', parent_id: 'cx-main/ag-1/1' }),
    ]));
    const prompts = events.filter((e: { kind: string }) => e.kind === 'input').map((e: { input: string }) => e.input);
    expect(prompts).toEqual(['Fix the parser']);
  });

  it('keeps a Codex session whose subagent file is missing, with the subagent left out', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const file = join(dir, 'sessions', '2030', '01', '01', 'rollout-2030-01-01T10-00-00-cx-solo.jsonl');
    writePi(file, [
      { ordinal: 0, timestamp: at(0), type: 'session_meta', payload: { id: 'cx-solo', cwd: '/work/app' } },
      { ordinal: 1, timestamp: at(1), type: 'event_msg', payload: { type: 'task_started', turn_id: 't1' } },
      { ordinal: 2, timestamp: at(2), type: 'event_msg', payload: { type: 'item_completed', turn_id: 't1', item: { type: 'SubAgentActivity', id: 'sa-1', kind: 'started', agent_thread_id: 'ag-9', agent_path: '/root/cart' } } },
      { ordinal: 3, timestamp: at(3), type: 'event_msg', payload: { type: 'task_complete', turn_id: 't1', last_agent_message: 'Done' } },
    ]);
    const r = flow(home, ['codex', file, '--tower', join(dir, 'towers', 'reviewed.tower.yaml')]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('recorded cx-solo: 1 runs, 1 tool calls (0 failed), tower "Reviewed"\n');
  });

  it('records two sessions that are both called session.jsonl, in two folders, as two jobs', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const tower = join(dir, 'towers', 'reviewed.tower.yaml');
    const one = join(dir, 'one', 'session.jsonl');
    const two = join(dir, 'two', 'session.jsonl');
    writePi(one, [{ type: 'session', id: 'pi-one', cwd: '/work/app' }, { type: 'message', id: 'm1', timestamp: at(0), message: { role: 'user', content: 'First' } }]);
    writePi(two, [{ type: 'session', id: 'pi-two', cwd: '/work/app' }, { type: 'message', id: 'm1', timestamp: at(0), message: { role: 'user', content: 'Second' } }]);
    expect(flow(home, ['pi', one, '--tower', tower]).status).toBe(0);
    expect(flow(home, ['pi', two, '--tower', tower]).status).toBe(0);
    expect((await storedJob(home, 'pi-one', 'app', 'pi')).runs).toHaveLength(1);
    expect((await storedJob(home, 'pi-two', 'app', 'pi')).runs).toHaveLength(1);
  });

  it('keeps a Codex session recorded twice as one job', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const file = join(dir, 'rollout.jsonl');
    writeFileSync(file, lines([{ timestamp: at(0), type: 'session_meta', payload: { id: 'cx-1' } }]) + codexLog());
    const args = ['codex', file, '--tower', join(dir, 'towers', 'reviewed.tower.yaml')];
    expect(flow(home, args).status).toBe(0);
    expect(flow(home, args).status).toBe(0);
    const { runs } = await storedJob(home, 'cx-1', 'app', 'codex');
    expect(runs).toHaveLength(1);
  });

  it('keeps the failed outcome of a Pi session as a person event that says error', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const file = join(dir, 'session-pi.jsonl');
    writeFileSync(file, piLog());
    const r = flow(home, ['pi', file, '--tower', join(dir, 'towers', 'reviewed.tower.yaml'), '--failed', 'Build broke']);
    expect(r.status).toBe(0);
    const { events } = await storedJob(home, 'session-pi', 'app', 'pi');
    expect(events.find((row: { kind: string }) => row.kind === 'outcome')).toMatchObject({ name: 'Build broke', status: 'error' });
  });

  it('keeps a Hermes session read from its database under its source, with the totals of the session', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const hermes = await hermesHome(dir);
    const r = flow(home, ['hermes', 'hs1', '--tower', join(dir, 'towers', 'reviewed.tower.yaml')], '', { HERMES_HOME: hermes });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('recorded Parser: 1 runs, 1 tool calls (0 failed), tower "Reviewed"\n');
    expect(r.stdout).not.toContain('not in the session');
    const { runs, events } = await storedJob(home, 'hs1', 'app', 'hermes');
    expect(runs[0]).toMatchObject({ prompt_tokens: 150, cached_tokens: 40, output_tokens: 30, cost: 0.002 });
    expect(events.filter((e: { kind: string }) => e.kind === 'tool')).toHaveLength(1);
  });

  it('writes nothing for a Hermes session id that is not in the database', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const hermes = await hermesHome(dir);
    const r = flow(home, ['hermes', 'nope', '--tower', join(dir, 'towers', 'reviewed.tower.yaml')], '', { HERMES_HOME: hermes });
    expect(r.status).toBe(1);
    expect(r.stderr).toBe(`${join(hermes, 'state.db')}: no session nope\n`);
    expect(existsSync(join(home, 'runs.db'))).toBe(false);
  });

  it('writes nothing when there is no Hermes database', { timeout: 30_000 }, () => {
    const { home, dir } = caseFolders();
    const empty = join(dir, 'empty-hermes');
    const r = flow(home, ['hermes', 'hs1', '--tower', join(dir, 'towers', 'reviewed.tower.yaml')], '', { HERMES_HOME: empty });
    expect(r.status).toBe(1);
    expect(r.stderr).toBe(`${join(empty, 'state.db')}: no Hermes database\n`);
    expect(existsSync(join(home, 'runs.db'))).toBe(false);
  });
});
