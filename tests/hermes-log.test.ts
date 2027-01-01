import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readHermesSession, type HermesMessage, type HermesSession } from '../src/core/hermes-log';
import { importSqlite } from '../src/server/history/db';
import { readHermes } from '../src/cli/hermes-store';

const session = (over: Partial<HermesSession> = {}): HermesSession => ({
  id: 's1',
  model: 'model-a',
  parent_session_id: null,
  title: null,
  cwd: '/work/shop',
  input_tokens: 0,
  output_tokens: 0,
  cache_read_tokens: 0,
  cache_write_tokens: 0,
  actual_cost_usd: null,
  started_at: 0,
  ...over,
});

const message = (over: Partial<HermesMessage> & Pick<HermesMessage, 'id' | 'role' | 'timestamp'>): HermesMessage => ({
  session_id: 's1',
  content: null,
  tool_call_id: null,
  tool_calls: null,
  finish_reason: null,
  display_kind: null,
  _compressed_summary: null,
  ...over,
});

const toolCalls = (...calls: [string, string, string][]) =>
  JSON.stringify(calls.map(([id, name, args]) => ({ id, function: { name, arguments: args } })));

describe('readHermesSession', () => {
  it('reads one turn with its requests, tools, report and the session totals', () => {
    const log = readHermesSession(
      session({ title: 'Fix', input_tokens: 100, output_tokens: 30, cache_read_tokens: 40, cache_write_tokens: 10, actual_cost_usd: 0.002 }),
      [
        message({ id: 1, role: 'user', timestamp: 1000.5, content: 'Fix the build' }),
        message({
          id: 2, role: 'assistant', timestamp: 1002.25, finish_reason: 'tool_calls',
          content: '', tool_calls: toolCalls(['call_1', 'terminal', '{"command":"npm test"}']),
        }),
        message({ id: 3, role: 'tool', timestamp: 1003, tool_call_id: 'call_1', content: '{"exit_code": 1, "output": "fail"}' }),
        message({ id: 4, role: 'assistant', timestamp: 1004, finish_reason: 'stop', content: 'Done.' }),
      ],
    );
    expect(log).toEqual({
      title: 'Fix',
      cwd: '/work/shop',
      turns: [
        {
          started: 1000500,
          ended: 1004000,
          finished: true,
          prompt: 'Fix the build',
          origin: 'human',
          report: 'Done.',
          requests: [
            { id: '2', model: 'model-a', started: 1000500, ended: 1002250, stopReason: 'tool_use' },
            { id: '4', model: 'model-a', started: 1003000, ended: 1004000, stopReason: 'stop', text: 'Done.' },
          ],
          tools: [
            {
              id: 'call_1',
              name: 'terminal',
              input: { command: 'npm test' },
              started: 1002250,
              ended: 1003000,
              done: true,
              failed: true,
              output: '{"exit_code": 1, "output": "fail"}',
            },
          ],
          totals: { promptTokens: 150, cachedTokens: 40, outputTokens: 30, cost: 0.002 },
        },
      ],
    });
  });

  it('gives no totals when the session has more than one turn', () => {
    const log = readHermesSession(session({ input_tokens: 10, output_tokens: 5, actual_cost_usd: 1 }), [
      message({ id: 1, role: 'user', timestamp: 1 }),
      message({ id: 2, role: 'assistant', timestamp: 2, finish_reason: 'stop', content: 'One' }),
      message({ id: 3, role: 'user', timestamp: 3, content: 'Two' }),
      message({ id: 4, role: 'assistant', timestamp: 4, finish_reason: 'stop', content: 'Two.' }),
    ]);
    expect(log.turns.map((t) => [t.prompt, t.finished, t.report])).toEqual([
      ['', true, 'One'],
      ['Two', true, 'Two.'],
    ]);
    expect(log.turns.map((t) => t.totals)).toEqual([undefined, undefined]);
  });

  it('keeps the visible prompt when a hidden row has the same time as it', () => {
    const log = readHermesSession(session(), [
      message({ id: 1, role: 'user', timestamp: 1, content: 'Hidden', display_kind: 'hidden' }),
      message({ id: 2, role: 'user', timestamp: 1, content: 'Visible' }),
      message({ id: 3, role: 'assistant', timestamp: 2, finish_reason: 'stop', content: 'Done.' }),
    ]);
    expect(log.turns.map((t) => t.prompt)).toEqual(['Visible']);
  });

  it('keeps the visible prompt when a compaction summary has the same time as it', () => {
    const log = readHermesSession(session(), [
      message({ id: 1, role: 'user', timestamp: 1, content: 'Summary', _compressed_summary: 1 }),
      message({ id: 2, role: 'user', timestamp: 1, content: 'Visible' }),
      message({ id: 3, role: 'assistant', timestamp: 2, finish_reason: 'stop', content: 'Done.' }),
    ]);
    expect(log.turns.map((t) => t.prompt)).toEqual(['Visible']);
  });

  it('joins a steer to the open turn and skips hidden rows and compaction summaries', () => {
    const log = readHermesSession(session({ input_tokens: 4 }), [
      message({ id: 1, role: 'user', timestamp: 1, content: 'Add a test' }),
      message({ id: 2, role: 'user', timestamp: 2, content: 'Use vitest', display_kind: 'steer' }),
      message({ id: 3, role: 'user', timestamp: 3, content: 'Hidden', display_kind: 'hidden' }),
      message({ id: 4, role: 'user', timestamp: 4, content: 'Summary', _compressed_summary: 1 }),
      message({ id: 5, role: 'assistant', timestamp: 5, finish_reason: 'stop', content: 'Added.' }),
    ]);
    expect(log.turns).toHaveLength(1);
    expect(log.turns[0]).toMatchObject({ prompt: 'Add a test\n\nUse vitest', origin: 'human', finished: true });
    expect(log.turns[0].requests.map((r) => r.id)).toEqual(['5']);
  });

  it('keeps a broken argument text as the input and marks a tool without a result as not done', () => {
    const log = readHermesSession(session(), [
      message({ id: 1, role: 'user', timestamp: 1, content: 'Run' }),
      message({
        id: 2, role: 'assistant', timestamp: 2, finish_reason: 'tool_calls',
        tool_calls: toolCalls(['call_1', 'terminal', '{"command":'], ['call_2', 'read_file', '{}']),
      }),
      message({ id: 3, role: 'tool', timestamp: 3, tool_call_id: 'call_2', content: '{"error": "missing"}' }),
    ]);
    expect(log.turns[0].tools).toEqual([
      { id: 'call_1', name: 'terminal', input: '{"command":', started: 2000, ended: 2000, done: false, failed: false, output: undefined },
      { id: 'call_2', name: 'read_file', input: {}, started: 2000, ended: 3000, done: true, failed: true, output: '{"error": "missing"}' },
    ]);
    expect(log.turns[0].finished).toBe(false);
  });

  it('counts a message written again with the same uid once, with its first text', () => {
    const log = readHermesSession(session(), [
      message({ id: 1, role: 'user', timestamp: 1, content: 'Run' }),
      message({ id: 2, message_uid: 'u2', role: 'assistant', timestamp: 2, finish_reason: 'tool_calls', content: 'Long text', tool_calls: toolCalls(['call_1', 'terminal', '{}']) }),
      message({ id: 3, message_uid: 'u2', role: 'assistant', timestamp: 2.5, finish_reason: 'tool_calls', content: 'Short', tool_calls: toolCalls(['call_1', 'terminal', '{}']) }),
    ]);
    expect(log.turns[0].tools.map((t) => t.id)).toEqual(['call_1']);
    expect(log.turns[0].requests.map((r) => [r.id, r.text])).toEqual([['2', 'Long text']]);
  });

  it('counts an assistant row with a new uid and the same time as one before as one request', () => {
    const log = readHermesSession(session(), [
      message({ id: 1, role: 'user', timestamp: 1, content: 'Hi' }),
      message({ id: 2, message_uid: 'u2', role: 'assistant', timestamp: 2, finish_reason: 'stop', content: 'Same' }),
      message({ id: 3, message_uid: 'u3', role: 'assistant', timestamp: 2, finish_reason: 'stop', content: 'Same' }),
    ]);
    expect(log.turns[0].requests.map((r) => r.id)).toEqual(['2']);
  });

  it('counts two assistant rows at different times with the same text as two requests', () => {
    const log = readHermesSession(session(), [
      message({ id: 1, role: 'user', timestamp: 1, content: 'Hi' }),
      message({ id: 2, role: 'assistant', timestamp: 2, finish_reason: 'stop', content: 'Again' }),
      message({ id: 3, role: 'assistant', timestamp: 3, finish_reason: 'stop', content: 'Again' }),
    ]);
    expect(log.turns[0].requests.map((r) => r.id)).toEqual(['2', '3']);
  });

  it('keeps two tool rows at the same time, one for each of two calls', () => {
    const log = readHermesSession(session(), [
      message({ id: 1, role: 'user', timestamp: 1, content: 'Run' }),
      message({ id: 2, role: 'assistant', timestamp: 2, finish_reason: 'tool_calls', tool_calls: toolCalls(['call_1', 'read_file', '{}'], ['call_2', 'read_file', '{}']) }),
      message({ id: 3, role: 'tool', timestamp: 3, tool_call_id: 'call_1', content: 'one' }),
      message({ id: 4, role: 'tool', timestamp: 3, tool_call_id: 'call_2', content: 'two' }),
    ]);
    expect(log.turns[0].tools.map((t) => [t.id, t.done, t.output])).toEqual([
      ['call_1', true, 'one'],
      ['call_2', true, 'two'],
    ]);
  });

  it('keeps every row that has no uid', () => {
    const log = readHermesSession(session(), [
      message({ id: 1, role: 'user', timestamp: 1, content: 'Hi' }),
      message({ id: 2, role: 'assistant', timestamp: 2, finish_reason: 'stop', content: 'One' }),
      message({ id: 3, role: 'assistant', timestamp: 3, finish_reason: 'stop', content: 'Two' }),
    ]);
    expect(log.turns[0].requests.map((r) => r.id)).toEqual(['2', '3']);
  });

  it('keeps the first result of a tool call and ignores a later one', () => {
    const log = readHermesSession(session(), [
      message({ id: 1, role: 'user', timestamp: 1, content: 'Run' }),
      message({ id: 2, role: 'assistant', timestamp: 2, finish_reason: 'tool_calls', tool_calls: toolCalls(['call_1', 'read_file', '{}']) }),
      message({ id: 3, role: 'tool', timestamp: 3, tool_call_id: 'call_1', content: 'first' }),
      message({ id: 4, role: 'tool', timestamp: 4, tool_call_id: 'call_1', content: 'second' }),
    ]);
    expect(log.turns[0].tools[0]).toMatchObject({ output: 'first', ended: 3000 });
  });

  it('gives no token figures for a one-turn session whose token columns are all 0', () => {
    const log = readHermesSession(session({ actual_cost_usd: 0.01 }), [
      message({ id: 1, role: 'user', timestamp: 1, content: 'Hi' }),
      message({ id: 2, role: 'assistant', timestamp: 2, finish_reason: 'stop', content: 'Hello' }),
    ]);
    expect(log.turns[0].totals).toEqual({ cost: 0.01 });
  });

  it('gives no token figures for a one-turn session with a null token column', () => {
    const log = readHermesSession(session({ input_tokens: null, output_tokens: 7, actual_cost_usd: 0.01 }), [
      message({ id: 1, role: 'user', timestamp: 1, content: 'Hi' }),
      message({ id: 2, role: 'assistant', timestamp: 2, finish_reason: 'stop', content: 'Hello' }),
    ]);
    expect(log.turns[0].totals).toEqual({ cost: 0.01 });
  });

  it('keeps the three token figures of a one-turn session with only output tokens', () => {
    const log = readHermesSession(session({ output_tokens: 7 }), [
      message({ id: 1, role: 'user', timestamp: 1, content: 'Hi' }),
      message({ id: 2, role: 'assistant', timestamp: 2, finish_reason: 'stop', content: 'Hello' }),
    ]);
    expect(log.turns[0].totals).toEqual({ promptTokens: 0, cachedTokens: 0, outputTokens: 7 });
  });
});

describe('readHermes', () => {
  let dir: string;
  let path: string;

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'hermes-'));
    path = join(dir, 'state.db');
    const sqlite = await importSqlite();
    if (!sqlite) throw new Error('node:sqlite is not available');
    const db = new sqlite.DatabaseSync(path);
    db.exec(`
      CREATE TABLE sessions (id TEXT PRIMARY KEY, model TEXT, parent_session_id TEXT, title TEXT, cwd TEXT, started_at REAL,
        ended_at REAL, input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER, cache_write_tokens INTEGER,
        actual_cost_usd REAL, estimated_cost_usd REAL);
      CREATE TABLE messages (id INTEGER PRIMARY KEY, session_id TEXT, role TEXT, content TEXT, tool_call_id TEXT,
        tool_calls TEXT, tool_name TEXT, timestamp REAL, finish_reason TEXT, display_kind TEXT, _compressed_summary INTEGER);
      INSERT INTO sessions (id, model, parent_session_id, title, cwd, started_at, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens)
        VALUES ('root', 'model-a', NULL, 'Root task', '/work/shop', 1, 10, 2, 0, 0),
               ('child', 'model-b', 'root', 'Child task', '/work/shop', 2, 0, 0, 0, 0),
               ('grand', 'model-c', 'child', NULL, '/work/shop', 3, 0, 0, 0, 0);
      INSERT INTO messages (id, session_id, role, content, timestamp, finish_reason) VALUES
        (1, 'root', 'user', 'Ship it', 10.0, NULL),
        (2, 'root', 'assistant', 'Shipped.', 11.5, 'stop'),
        (3, 'child', 'user', 'Look', 12.0, NULL),
        (4, 'child', 'assistant', 'Looked.', 12.5, 'stop'),
        (5, 'grand', 'user', 'Check', 13.0, NULL),
        (6, 'grand', 'assistant', 'Checked.', 13.25, 'stop');
    `);
    db.close();
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('reads the session with its subagents and their subagents, each once', async () => {
    const found = await readHermes(path, 'root');
    expect(found?.log.turns.map((t) => t.report)).toEqual(['Shipped.']);
    expect(found?.subagents.map((s) => [s.id, s.type, s.description, s.log.turns[0].report])).toEqual([
      ['child', 'subagent', 'Child task', 'Looked.'],
      ['grand', 'subagent', undefined, 'Checked.'],
    ]);
  });

  it('gives each subagent the turn of its parent that was running when it started', async () => {
    const sqlite = await importSqlite();
    if (!sqlite) throw new Error('node:sqlite is not available');
    const db = new sqlite.DatabaseSync(path);
    db.exec(`
      INSERT INTO messages (id, session_id, role, content, timestamp, finish_reason) VALUES
        (7, 'root', 'user', 'Again', 30.0, NULL),
        (8, 'root', 'assistant', 'Again.', 31.0, 'stop');
      UPDATE sessions SET started_at = 20 WHERE id = 'child';
      UPDATE sessions SET started_at = 40 WHERE id = 'grand';
    `);
    db.close();
    const found = await readHermes(path, 'root');
    expect(found?.log.turns).toHaveLength(2);
    expect(found?.subagents.map((s) => [s.id, s.parent])).toEqual([
      ['child', { id: 'main', at: 20000 }],
      ['grand', { id: 'child', at: 40000 }],
    ]);
  });

  it('answers undefined for an unknown session and leaves the file unchanged', async () => {
    const before = readFileSync(path);
    expect(await readHermes(path, 'nope')).toBeUndefined();
    await readHermes(path, 'root');
    expect(readFileSync(path).equals(before)).toBe(true);
  });
});
