import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { importSqlite } from '../src/server/history/db';
import { openStore } from '../tools/squad/trace-store.mjs';
import { cleanEnv } from './fixtures/clean-env';

const CLI = resolve('bin/flow-tower.js');
const root = mkdtempSync(join(tmpdir(), 'flow-tower-record-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const NOW = Date.now() - 3_600_000;
const at = (seconds: number) => new Date(NOW + seconds * 1000).toISOString();
const SECRET = 'sk-abcdefghijklmnopqrstuvwx';
const USAGE_LINE = 'usage: flow-tower record claude-code|codex|pi <session.jsonl> --tower <tower> [--delivered <what> | --failed <why>] | record hermes <session id> --tower <tower> [--delivered <what> | --failed <why>] | record rows <file.json|->\n';

let cases = 0;

/** A fresh user folder and project folder for one case; tracing is on unless `tracing` is false. */
function caseFolders({ tracing = true } = {}) {
  const n = cases++;
  const home = join(root, `home-${n}`);
  const dir = join(root, `case-${n}`);
  mkdirSync(home, { recursive: true });
  mkdirSync(join(dir, 'towers'), { recursive: true });
  if (tracing) writeFileSync(join(home, 'config.json'), '{ "tracing": true }\n');
  writeFileSync(join(dir, 'towers', 'reviewed.tower.yaml'), [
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
  return { home, dir };
}

const lines = (rows: object[]) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n';

/** One session with a title, a failing tool, a secret in a result, and two subagents: one with a node, one without. */
function writeSession(dir: string) {
  const file = join(dir, 'abc.jsonl');
  writeFileSync(file, lines([
    { type: 'ai-title', aiTitle: 'Parser fails' },
    { type: 'user', timestamp: at(0), cwd: '/work/app', message: { role: 'user', content: 'fix the parser' } },
    { type: 'assistant', timestamp: at(1), message: { id: 'msg-1', model: 'model-x', stop_reason: 'tool_use', usage: { input_tokens: 10, output_tokens: 5 }, content: [
      { type: 'tool_use', id: 'call-agent', name: 'Agent', input: { prompt: 'check it' } },
      { type: 'tool_use', id: 'call-bash', name: 'Bash', input: { command: 'ls' } },
    ] } },
    { type: 'user', timestamp: at(2), toolUseResult: { agentId: 'a1' }, message: { role: 'user', content: [
      { type: 'tool_result', tool_use_id: 'call-agent', content: 'done', is_error: false },
    ] } },
    { type: 'user', timestamp: at(3), message: { role: 'user', content: [
      { type: 'tool_result', tool_use_id: 'call-bash', content: `token ${SECRET} leaked`, is_error: true },
    ] } },
    { type: 'assistant', timestamp: at(4), message: { id: 'msg-2', model: 'model-x', stop_reason: 'end_turn', usage: { input_tokens: 12, output_tokens: 6 }, content: [
      { type: 'text', text: 'all done' },
    ] } },
  ]));
  const sub = join(dir, 'abc', 'subagents');
  mkdirSync(sub, { recursive: true });
  for (const [id, agentType] of [['a1', 'code-reviewer'], ['a2', 'planner']]) {
    writeFileSync(join(sub, `agent-${id}.jsonl`), lines([
      { type: 'user', timestamp: at(1.5), message: { role: 'user', content: 'check it' } },
      { type: 'assistant', timestamp: at(1.8), message: { id: `${id}-1`, model: 'model-y', stop_reason: 'end_turn', usage: { input_tokens: 3, output_tokens: 2 }, content: [
        { type: 'text', text: 'reviewed' },
      ] } },
    ]));
    writeFileSync(join(sub, `agent-${id}.meta.json`), JSON.stringify({ agentType, description: 'check the change' }));
  }
  return file;
}

function flow(home: string, args: string[], input = '', extra: NodeJS.ProcessEnv = {}) {
  const env = cleanEnv({ FLOW_TOWER_HOME: home, ...extra });
  delete env.SQUAD_LEDGER;
  return spawnSync(process.execPath, [CLI, 'record', ...args], { cwd: root, encoding: 'utf8', timeout: 30_000, input, env });
}

async function storedJob(home: string, job: string, project: string | null = 'app', source = 'claude-code') {
  const store = await openStore(join(home, 'runs.db'));
  try {
    return { runs: store.runs({ source, project, job }), events: store.events({ source, project, job }) };
  } finally {
    store.close();
  }
}

describe('record claude-code (#588)', () => {
  it('keeps a session with its subagents, their node and their parent run', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const file = writeSession(dir);
    const r = flow(home, ['claude-code', file, '--tower', join(dir, 'towers', 'reviewed.tower.yaml')]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('recorded Parser fails: 3 runs, 2 tool calls (1 failed), tower "Reviewed"\n');
    const { runs } = await storedJob(home, 'abc');
    const byId = Object.fromEntries(runs.map((row: { id: string }) => [row.id, row]));
    expect(byId['abc/main/1']).toMatchObject({ agent: 'main', node: 'top.lead', parent_id: null });
    expect(byId['abc/a1/1']).toMatchObject({ agent: 'code-reviewer', node: 'bottom.review', parent_id: 'abc/main/1' });
  });

  it('names the agent that has no node in the tower', { timeout: 30_000 }, () => {
    const { home, dir } = caseFolders();
    const r = flow(home, ['claude-code', writeSession(dir), '--tower', join(dir, 'towers', 'reviewed.tower.yaml')]);
    expect(r.stdout).toContain('  no node in the tower for: planner\n');
    expect(r.stdout).toContain('  open the tower, then Trace: ');
  });

  it('keeps the same number of rows when the same session is recorded twice', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const args = ['claude-code', writeSession(dir), '--tower', join(dir, 'towers', 'reviewed.tower.yaml')];
    expect(flow(home, args).status).toBe(0);
    const first = await storedJob(home, 'abc');
    expect(flow(home, args).status).toBe(0);
    const second = await storedJob(home, 'abc');
    expect(second.runs).toHaveLength(3);
    expect(second.events).toHaveLength(first.events.length);
  });

  it('keeps a secret that a tool printed out of the store', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    flow(home, ['claude-code', writeSession(dir), '--tower', join(dir, 'towers', 'reviewed.tower.yaml')]);
    const { events } = await storedJob(home, 'abc');
    expect(JSON.stringify(events)).not.toContain(SECRET);
  });

  it('refuses a session with no turn and writes nothing', { timeout: 30_000 }, () => {
    const { home, dir } = caseFolders();
    const empty = join(dir, 'empty.jsonl');
    writeFileSync(empty, '');
    const r = flow(home, ['claude-code', empty, '--tower', join(dir, 'towers', 'reviewed.tower.yaml')]);
    expect(r.status).toBe(1);
    expect(r.stderr).toBe(`${empty}: no turn in the log\n`);
    expect(existsSync(join(home, 'runs.db'))).toBe(false);
  });

  it('names a session file that cannot be read and writes nothing', { timeout: 30_000 }, () => {
    const { home, dir } = caseFolders();
    const missing = join(dir, 'missing.jsonl');
    const r = flow(home, ['claude-code', missing, '--tower', join(dir, 'towers', 'reviewed.tower.yaml')]);
    expect(r.status).toBe(1);
    expect(r.stderr.startsWith(`${missing}: `)).toBe(true);
    expect(existsSync(join(home, 'runs.db'))).toBe(false);
  });

  it('refuses a tower name that matches no tower', { timeout: 30_000 }, () => {
    const { home, dir } = caseFolders();
    const r = flow(home, ['claude-code', writeSession(dir), '--tower', 'no-such-tower-zq']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('no tower at or named "no-such-tower-zq"');
  });

  it('records under the one tower in a folder, not under a tower of a sub-folder', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    mkdirSync(join(dir, 'towers', 'nested'), { recursive: true });
    writeFileSync(join(dir, 'towers', 'nested', 'other.tower.yaml'), 'name: Other\nlayers:\n  - id: top\n    title: Top\n    nodes:\n      - { id: x, match: ["agent:planner"] }\n');
    const r = flow(home, ['claude-code', writeSession(dir), '--tower', join(dir, 'towers')]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('tower "Reviewed"\n');
    expect((await storedJob(home, 'abc')).runs).toHaveLength(3);
  });

  it('names both towers of a folder that holds two, and writes nothing', { timeout: 30_000 }, () => {
    const { home, dir } = caseFolders();
    const pair = join(dir, 'pair');
    mkdirSync(pair);
    writeFileSync(join(pair, 'b.tower.yaml'), 'name: Beta\nlayers: []\n');
    writeFileSync(join(pair, 'a.tower.yaml'), 'name: Alpha\nlayers: []\n');
    const r = flow(home, ['claude-code', writeSession(dir), '--tower', pair]);
    expect(r.status).toBe(1);
    expect(r.stderr).toBe(`${pair} holds several towers: a.tower.yaml, b.tower.yaml: pass one of them\n`);
    expect(existsSync(join(home, 'runs.db'))).toBe(false);
  });

  it('finds the node of a subagent by the description of its Agent call, given by tower name', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const file = join(dir, 'devops.jsonl');
    writeFileSync(file, lines([
      { type: 'user', timestamp: at(0), cwd: '/work/app', message: { role: 'user', content: 'ship the pipeline' } },
      { type: 'assistant', timestamp: at(1), message: { id: 'msg-d1', model: 'model-x', stop_reason: 'end_turn', usage: { input_tokens: 4, output_tokens: 2 }, content: [
        { type: 'text', text: 'shipped' },
      ] } },
    ]));
    const sub = join(dir, 'devops', 'subagents');
    mkdirSync(sub, { recursive: true });
    writeFileSync(join(sub, 'agent-d1.jsonl'), lines([
      { type: 'user', timestamp: at(0.5), message: { role: 'user', content: 'review the pipeline' } },
      { type: 'assistant', timestamp: at(0.8), message: { id: 'msg-d2', model: 'model-y', stop_reason: 'end_turn', usage: { input_tokens: 3, output_tokens: 2 }, content: [
        { type: 'text', text: 'reviewed' },
      ] } },
    ]));
    writeFileSync(join(sub, 'agent-d1.meta.json'), JSON.stringify({ agentType: 'general-purpose', description: 'devops cicd review' }));
    const r = flow(home, ['claude-code', file, '--tower', 'devops-studio']);
    expect(r.status).toBe(0);
    const { runs } = await storedJob(home, 'devops');
    expect(runs.find((row: { id: string }) => row.id === 'devops/d1/1')).toMatchObject({ agent: 'general-purpose' });
    expect(runs.find((row: { id: string }) => row.id === 'devops/d1/1')?.node).not.toBeNull();
  });

  it('gives a session in a sub-folder of a git repository the name of the repository', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const shop = join(dir, 'my-shop');
    const sub = join(shop, 'src', 'pages');
    mkdirSync(sub, { recursive: true });
    expect(spawnSync('git', ['init', '-q', shop]).status).toBe(0);
    const file = join(dir, 'shop.jsonl');
    writeFileSync(file, lines([
      { type: 'user', timestamp: at(0), cwd: sub, message: { role: 'user', content: 'add a cart' } },
      { type: 'assistant', timestamp: at(1), message: { id: 'msg-s1', model: 'model-x', stop_reason: 'end_turn', usage: { input_tokens: 4, output_tokens: 2 }, content: [
        { type: 'text', text: 'added' },
      ] } },
    ]));
    const r = flow(home, ['claude-code', file, '--tower', join(dir, 'towers', 'reviewed.tower.yaml')]);
    expect(r.status).toBe(0);
    expect((await storedJob(home, 'shop', 'my-shop')).runs).toHaveLength(1);
  });

  it('names a session whose folder is gone by the last folder of its path', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const file = join(dir, 'gone.jsonl');
    writeFileSync(file, lines([
      { type: 'user', timestamp: at(0), cwd: join(root, 'deleted-checkout'), message: { role: 'user', content: 'tidy up' } },
      { type: 'assistant', timestamp: at(1), message: { id: 'msg-g1', model: 'model-x', stop_reason: 'end_turn', usage: { input_tokens: 4, output_tokens: 2 }, content: [
        { type: 'text', text: 'tidied' },
      ] } },
    ]));
    const r = flow(home, ['claude-code', file, '--tower', join(dir, 'towers', 'reviewed.tower.yaml')]);
    expect(r.status).toBe(0);
    expect((await storedJob(home, 'gone', 'deleted-checkout')).runs).toHaveLength(1);
  });

  it('refuses a tower file with an error and writes nothing', { timeout: 30_000 }, () => {
    const { home, dir } = caseFolders();
    const broken = join(dir, 'towers', 'broken.tower.yaml');
    writeFileSync(broken, 'name: [broken\n');
    const r = flow(home, ['claude-code', writeSession(dir), '--tower', broken]);
    expect(r.status).toBe(1);
    expect(r.stderr.startsWith(`${broken}: `)).toBe(true);
    expect(r.stderr.endsWith('; run flow-tower validate\n')).toBe(true);
    expect(existsSync(join(home, 'runs.db'))).toBe(false);
  });

  it('keeps the delivered outcome as a person event that says ok', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const args = ['claude-code', writeSession(dir), '--tower', join(dir, 'towers', 'reviewed.tower.yaml'), '--delivered', 'Parser fixed'];
    expect(flow(home, args).status).toBe(0);
    const { events } = await storedJob(home, 'abc');
    expect(events.find((row: { kind: string }) => row.kind === 'outcome')).toMatchObject({ name: 'Parser fixed', status: 'ok' });
  });

  it('keeps the failed outcome as a person event that says error', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const args = ['claude-code', writeSession(dir), '--tower', join(dir, 'towers', 'reviewed.tower.yaml'), '--failed', 'Build broke'];
    expect(flow(home, args).status).toBe(0);
    const { events } = await storedJob(home, 'abc');
    expect(events.find((row: { kind: string }) => row.kind === 'outcome')).toMatchObject({ name: 'Build broke', status: 'error' });
  });

  it('prints the usage and writes nothing when both --delivered and --failed are given', { timeout: 30_000 }, () => {
    const { home, dir } = caseFolders();
    const args = ['claude-code', writeSession(dir), '--tower', join(dir, 'towers', 'reviewed.tower.yaml'), '--delivered', 'a', '--failed', 'b'];
    const r = flow(home, args);
    expect(r.status).toBe(2);
    expect(r.stderr).toBe(USAGE_LINE);
    expect(existsSync(join(home, 'runs.db'))).toBe(false);
  });

  it('prints the usage and writes nothing when --delivered is empty', { timeout: 30_000 }, () => {
    const { home, dir } = caseFolders();
    const args = ['claude-code', writeSession(dir), '--tower', join(dir, 'towers', 'reviewed.tower.yaml'), '--delivered', ''];
    const r = flow(home, args);
    expect(r.status).toBe(2);
    expect(r.stderr).toBe(USAGE_LINE);
    expect(existsSync(join(home, 'runs.db'))).toBe(false);
  });

  it('records nothing and says so when tracing is off', { timeout: 30_000 }, () => {
    const { home, dir } = caseFolders({ tracing: false });
    const r = flow(home, ['claude-code', writeSession(dir), '--tower', join(dir, 'towers', 'reviewed.tower.yaml')]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('recording is off: set "tracing": true in ');
    expect(existsSync(join(home, 'runs.db'))).toBe(false);
  });
});

describe('record a worktree (#588)', () => {
  it('records again after the worktree folder is removed, with the same runs', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const shop = join(dir, 'shop');
    const wt = join(dir, 'shop-wt');
    mkdirSync(shop, { recursive: true });
    const git = (args: string[]) => spawnSync('git', ['-C', shop, '-c', 'user.name=dev', '-c', 'user.email=dev@example.invalid', ...args]);
    expect(git(['init', '-q']).status).toBe(0);
    expect(git(['commit', '-q', '--allow-empty', '-m', 'init']).status).toBe(0);
    expect(git(['worktree', 'add', '-q', wt]).status).toBe(0);
    const file = join(dir, 'wt.jsonl');
    writeFileSync(file, lines([
      { type: 'user', timestamp: at(0), cwd: wt, message: { role: 'user', content: 'tidy the cart' } },
      { type: 'assistant', timestamp: at(1), message: { id: 'msg-w1', model: 'model-x', stop_reason: 'end_turn', usage: { input_tokens: 4, output_tokens: 2 }, content: [
        { type: 'text', text: 'tidied' },
      ] } },
    ]));
    const args = ['claude-code', file, '--tower', join(dir, 'towers', 'reviewed.tower.yaml')];
    expect(flow(home, args).status).toBe(0);
    expect((await storedJob(home, 'wt', 'shop')).runs).toHaveLength(1);

    rmSync(wt, { recursive: true, force: true });
    const again = flow(home, args);
    expect(again.status).toBe(0);
    expect((await storedJob(home, 'wt', 'shop-wt')).runs).toHaveLength(1);
  });
});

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
    expect(runs[0].cost).not.toBeNull();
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

describe('record rows (#588)', () => {
  // Recent times: the store prunes rows older than a year at every open.
  const rows = {
    jobs: [{
      source: 'trial-bot', job: 'run-1', tower: 'Trial', project: null,
      runs: [{ id: 'trial-r1', agent: 'coder', started: NOW, ended: NOW + 500, outcome: 'finish' }],
      events: [{ id: 'trial-e1', runId: 'trial-r1', kind: 'call', started: NOW, ended: NOW + 100, output: 'hi' }],
    }],
  };

  it('keeps the rows of a file and reports each job', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const file = join(dir, 'rows.json');
    writeFileSync(file, JSON.stringify(rows));
    const r = flow(home, ['rows', file]);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('recorded run-1: 1 runs, 1 events, tower "Trial"\n');
    expect((await storedJob(home, 'run-1', null, 'trial-bot')).runs).toHaveLength(1);
  });

  it('keeps the rows read from stdin with -', { timeout: 30_000 }, async () => {
    const { home } = caseFolders();
    const r = flow(home, ['rows', '-'], JSON.stringify(rows));
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('recorded run-1: 1 runs, 1 events, tower "Trial"\n');
    expect((await storedJob(home, 'run-1', null, 'trial-bot')).events).toHaveLength(1);
  });

  it('refuses the same job and ids under another project and keeps the first job', { timeout: 30_000 }, async () => {
    const { home, dir } = caseFolders();
    const first = join(dir, 'first.json');
    const second = join(dir, 'second.json');
    writeFileSync(first, JSON.stringify(rows));
    writeFileSync(second, JSON.stringify({ jobs: [{ ...rows.jobs[0], project: 'other' }] }));
    expect(flow(home, ['rows', first]).status).toBe(0);
    const r = flow(home, ['rows', second]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('record: nothing written: ');
    expect((await storedJob(home, 'run-1', null, 'trial-bot')).runs).toHaveLength(1);
    expect((await storedJob(home, 'run-1', null, 'trial-bot')).events).toHaveLength(1);
  });

  it('names the path of a row with a missing field and writes nothing', { timeout: 30_000 }, () => {
    const { home, dir } = caseFolders();
    const bad = structuredClone(rows);
    delete (bad.jobs[0].runs[0] as Partial<typeof bad.jobs[0]['runs'][0]>).agent;
    const file = join(dir, 'bad.json');
    writeFileSync(file, JSON.stringify(bad));
    const r = flow(home, ['rows', file]);
    expect(r.status).toBe(1);
    expect(r.stderr.startsWith(`${file}: jobs.0.runs.0.agent: `)).toBe(true);
    expect(existsSync(join(home, 'runs.db'))).toBe(false);
  });

  it('names the path of an outcome row with no status and writes nothing', { timeout: 30_000 }, () => {
    const { home, dir } = caseFolders();
    const bad = { jobs: [{ ...rows.jobs[0], events: [{ id: 'trial-e2', kind: 'outcome', name: 'Shipped', started: NOW, ended: NOW }] }] };
    const file = join(dir, 'outcome.json');
    writeFileSync(file, JSON.stringify(bad));
    const r = flow(home, ['rows', file]);
    expect(r.status).toBe(1);
    expect(r.stderr.startsWith(`${file}: jobs.0.events.0.status: `)).toBe(true);
    expect(existsSync(join(home, 'runs.db'))).toBe(false);
  });

  it('refuses the squad source by name', { timeout: 30_000 }, () => {
    const { home, dir } = caseFolders();
    const squad = structuredClone(rows);
    squad.jobs[0].source = 'dev-squad';
    const file = join(dir, 'squad.json');
    writeFileSync(file, JSON.stringify(squad));
    const r = flow(home, ['rows', file]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('the source "dev-squad" belongs to the squad');
    expect(existsSync(join(home, 'runs.db'))).toBe(false);
  });

  it('prints the usage and writes nothing when --delivered is given', { timeout: 30_000 }, () => {
    const { home, dir } = caseFolders();
    const file = join(dir, 'rows.json');
    writeFileSync(file, JSON.stringify(rows));
    const r = flow(home, ['rows', file, '--delivered', 'Parser fixed']);
    expect(r.status).toBe(2);
    expect(r.stderr).toBe(USAGE_LINE);
    expect(existsSync(join(home, 'runs.db'))).toBe(false);
  });

  it('prints the usage and writes nothing when --failed is given', { timeout: 30_000 }, () => {
    const { home, dir } = caseFolders();
    const file = join(dir, 'rows.json');
    writeFileSync(file, JSON.stringify(rows));
    const r = flow(home, ['rows', file, '--failed', 'Build broke']);
    expect(r.status).toBe(2);
    expect(r.stderr).toBe(USAGE_LINE);
    expect(existsSync(join(home, 'runs.db'))).toBe(false);
  });

  it('prints the usage and writes nothing when --tower is given', { timeout: 30_000 }, () => {
    const { home, dir } = caseFolders();
    const file = join(dir, 'rows.json');
    writeFileSync(file, JSON.stringify(rows));
    const r = flow(home, ['rows', file, '--tower', join(dir, 'towers', 'reviewed.tower.yaml')]);
    expect(r.status).toBe(2);
    expect(r.stderr).toBe(USAGE_LINE);
    expect(existsSync(join(home, 'runs.db'))).toBe(false);
  });
});

describe('record usage (#588)', () => {
  it('prints the usage and exits 2 with no subcommand', { timeout: 30_000 }, () => {
    const { home } = caseFolders();
    const r = flow(home, []);
    expect(r.status).toBe(2);
    expect(r.stderr).toBe(USAGE_LINE);
  });
});
