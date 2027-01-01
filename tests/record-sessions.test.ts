import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
