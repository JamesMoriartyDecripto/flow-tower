import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { tracePath } from '../tools/squad/trace.mjs';

// A run with tracing on writes one runs.db row: its id is in the footer (when the run finishes), and the row holds the
// outcome, cost, tokens and commit. The model is a fetch the child replaces (as in squad-terminal-events.test.ts).
const RUN = 'tools/squad/run.mjs';
const FINISH = JSON.stringify({ report: 'Done.\n\nKnown gaps: none' });
const FINISH_REPLY = { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'finish', arguments: FINISH } }] };
const SPAWN = { timeout: 60_000 };

// Every answer carries a cost of 0.002, 100 prompt tokens (40 cached) and 20 completion tokens.
const FIXTURE = `
import { appendFileSync } from 'node:fs';
globalThis.fetch = async (url, init) => {
  appendFileSync(process.env.SQUAD_MOCK_REQUESTS, JSON.stringify({ messages: JSON.parse(init.body).messages }) + '\\n');
  const mode = process.env.SQUAD_MOCK_MODE;
  if (mode === 'hang') { setInterval(() => {}, 1000); return new Promise(() => {}); }
  if (mode === 'http') return new Response(JSON.stringify({ error: { message: 'refused' } }), { status: 402, headers: { 'Content-Type': 'application/json' } });
  const usage = { cost: 0.002, prompt_tokens: 100, completion_tokens: 20, prompt_tokens_details: { cached_tokens: 40 } };
  return new Response(JSON.stringify({ choices: [{ message: JSON.parse(process.env.SQUAD_MOCK_REPLY), finish_reason: 'stop' }], usage }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
`;

type Result = { code: number; stdout: string; stderr: string };
type Setup = { dir: string; repo: string; task: string; env: Record<string, string>; requests: string; commit: string };

const roots: string[] = [];
const children = new Set<ChildProcess>();
// Each live child closes before its fixture root is removed, so no child writes into a deleted folder.
afterEach(async () => {
  await Promise.all(
    [...children].map(
      (c) =>
        new Promise<void>((ok) => {
          if (c.pid === undefined) return ok();
          c.once('close', () => ok());
          c.kill('SIGKILL');
        }),
    ),
  );
  children.clear();
  for (const d of roots.splice(0)) rmSync(d, { recursive: true, force: true });
});

// A fresh folder per test: a git repo with one commit, a user folder with config.json, a fake model and a ledger.
function setup(mode: string, tracing: boolean): Setup {
  const dir = mkdtempSync(join(tmpdir(), 'squad-trace-run-'));
  roots.push(dir);
  const repo = join(dir, 'repo');
  mkdirSync(repo);
  execFileSync('git', ['init', '-q'], { cwd: repo });
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'init'], { cwd: repo });
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
  const task = join(dir, 'task.md');
  writeFileSync(task, 'Check the trace row.');
  writeFileSync(join(dir, 'mock-fetch.mjs'), FIXTURE);
  writeFileSync(join(dir, 'config.json'), JSON.stringify({ tracing }));
  const requests = join(dir, 'requests.jsonl');
  const env: Record<string, string> = {
    HOME: dir,
    FLOW_TOWER_HOME: dir,
    SQUAD_LEDGER: join(dir, 'ledger.jsonl'),
    SQUAD_MOCK_REQUESTS: requests,
    SQUAD_MOCK_MODE: mode,
    SQUAD_MOCK_REPLY: JSON.stringify(FINISH_REPLY),
    OPENROUTER_API_KEY: 'test-key',
    FLOW_TOWER_URL: 'http://127.0.0.1:1',
  };
  return { dir, repo, task, env, requests, commit };
}

// Spawns the runner with the fake model preloaded. The child is returned so a test can signal it.
function start(t: Setup): { child: ChildProcess; done: Promise<Result> } {
  const { SQUAD_PACE: _pace, FLOW_TOWER_CLI: _cli, ...host } = process.env;
  const args = ['--import', pathToFileURL(join(t.dir, 'mock-fetch.mjs')).href, RUN, '--model', 'vendor-a/model-x', '--node', 'specialists.coder', '--task', t.task, '--role', 'coder', '--loop', '--repo', t.repo];
  const child = spawn('node', args, { env: { ...host, ...t.env } as NodeJS.ProcessEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  children.add(child);
  const timer = setTimeout(() => child.kill('SIGKILL'), SPAWN.timeout);
  let stdout = '', stderr = '';
  child.stdout?.on('data', (c: Buffer) => { stdout += c; });
  child.stderr?.on('data', (c: Buffer) => { stderr += c; });
  const done = new Promise<Result>((resolve) => {
    const finish = (code: number, extraErr = '') => {
      if (!children.delete(child)) return;
      clearTimeout(timer);
      resolve({ code, stdout, stderr: stderr + extraErr });
    };
    child.on('error', (err) => finish(-1, String(err)));
    child.on('close', (code) => finish(code ?? -1));
  });
  return { child, done };
}

// Polls for the request marker the fake model writes, within a bounded deadline (no fixed sleep).
async function waitForFile(file: string, ms = 20_000) {
  const deadline = Date.now() + ms;
  while (!existsSync(file)) {
    if (Date.now() > deadline) throw new Error(`no request marker at ${file}`);
    await new Promise((r) => setTimeout(r, 25));
  }
}

// The distinct towers of the events the test's run wrote, read straight from runs.db.
function eventTowers(t: Setup): string[] {
  const db = new DatabaseSync(tracePath({ FLOW_TOWER_HOME: t.dir, SQUAD_LEDGER: t.env.SQUAD_LEDGER }), { readOnly: true });
  try {
    return (db.prepare('SELECT DISTINCT tower FROM events').all() as { tower: string }[]).map((r) => r.tower);
  } finally {
    db.close();
  }
}

// The one run row the test's run wrote, read straight from runs.db (a test runs one job, so one row).
function onlyRun(t: Setup) {
  const db = new DatabaseSync(tracePath({ FLOW_TOWER_HOME: t.dir, SQUAD_LEDGER: t.env.SQUAD_LEDGER }), { readOnly: true });
  try {
    return db.prepare('SELECT * FROM runs').all();
  } finally {
    db.close();
  }
}

describe('a traced role run writes its own runs.db row', () => {
  it('a finished run: the footer names the run, and its row holds the outcome, cost, tokens and commit', SPAWN, async () => {
    const t = setup('finish', true);
    const r = await start(t).done;
    expect(r.code).toBe(0);
    const [row] = onlyRun(t);
    expect(r.stdout).toContain(` · run ${row.id} · log `);
    expect(row).toMatchObject({
      agent: 'coder', model: 'vendor-a/model-x', node: 'specialists.coder', commit_sha: t.commit,
      outcome: 'finish', mode: 'loop', cost: 0.002, prompt_tokens: 100, cached_tokens: 40, output_tokens: 20,
    });
  });

  it('an HTTP refusal leaves the row with outcome http-error', SPAWN, async () => {
    const t = setup('http', true);
    const r = await start(t).done;
    expect(r.code).toBe(1);
    expect(onlyRun(t)).toMatchObject([{ outcome: 'http-error', commit_sha: t.commit }]);
  });

  it('a run stopped with SIGTERM leaves the row with outcome interrupted', SPAWN, async () => {
    const t = setup('hang', true);
    const { child, done } = start(t);
    await waitForFile(t.requests);
    child.kill('SIGTERM');
    const r = await done;
    expect(r.code).toBe(143);
    expect(onlyRun(t)).toMatchObject([{ outcome: 'interrupted' }]);
  });

  it('with tracing off no runs.db is written and the footer has no run id', SPAWN, async () => {
    const t = setup('finish', false);
    const r = await start(t).done;
    expect(r.code).toBe(0);
    expect(existsSync(tracePath({ FLOW_TOWER_HOME: t.dir, SQUAD_LEDGER: t.env.SQUAD_LEDGER }))).toBe(false);
    expect(r.stdout).not.toContain(' · run ');
  });

  it('a runs.db that cannot open warns tracing off, and the run still exits 0 with no run id', SPAWN, async () => {
    const t = setup('finish', true);
    mkdirSync(tracePath({ FLOW_TOWER_HOME: t.dir, SQUAD_LEDGER: t.env.SQUAD_LEDGER }));
    const r = await start(t).done;
    expect(r.code).toBe(0);
    expect(r.stderr).toContain('tracing off');
    expect(r.stdout).not.toContain(' · run ');
  });
});

// A fake model that answers from a list of replies, one per request: the reply index is the request count so far.
const FIXTURE_SEQ = `
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
globalThis.fetch = async (url, init) => {
  const file = process.env.SQUAD_MOCK_REQUESTS;
  const n = existsSync(file) ? readFileSync(file, 'utf8').split('\\n').filter(Boolean).length : 0;
  appendFileSync(file, JSON.stringify({ messages: JSON.parse(init.body).messages }) + '\\n');
  const mode = process.env.SQUAD_MOCK_MODE;
  if (mode === 'http') return new Response(JSON.stringify({ error: { message: 'refused' } }), { status: 402, headers: { 'Content-Type': 'application/json' } });
  if (mode === 'json-always' || (mode === 'json-once' && n === 0)) return new Response(new ReadableStream({ start(c) { c.error(new DOMException('The operation timed out.', 'TimeoutError')); } }), { status: 200 });
  const replies = JSON.parse(process.env.SQUAD_MOCK_REPLIES);
  const usage = { cost: 0.002, prompt_tokens: 100, completion_tokens: 20, prompt_tokens_details: { cached_tokens: 40 } };
  return new Response(JSON.stringify({ choices: [{ message: replies[Math.min(n, replies.length - 1)], finish_reason: 'stop' }], usage }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
`;

const READ_CALL = { role: 'assistant', content: null, tool_calls: [{ id: 'r1', type: 'function', function: { name: 'read_file', arguments: JSON.stringify({ path: 'notes.txt' }) } }] };
const MISSING_CALL = { role: 'assistant', content: null, tool_calls: [{ id: 'm1', type: 'function', function: { name: 'read_file', arguments: JSON.stringify({ path: 'missing.txt' }) } }] };
const VERDICT = { role: 'assistant', content: JSON.stringify({ verdict: 'approve', findings: [] }) };

// Runs the runner with the sequenced fake model; `args` replaces the default coder arguments.
function runSeq(t: Setup, replies: unknown[], mode: string, args: string[]): { child: ChildProcess; done: Promise<Result> } {
  writeFileSync(join(t.dir, 'mock-seq.mjs'), FIXTURE_SEQ);
  const { SQUAD_PACE: _pace, FLOW_TOWER_CLI: _cli, ...host } = process.env;
  const env = { ...host, ...t.env, SQUAD_MOCK_MODE: mode, SQUAD_MOCK_REPLIES: JSON.stringify(replies) };
  const child = spawn('node', ['--import', pathToFileURL(join(t.dir, 'mock-seq.mjs')).href, RUN, ...args], { env: env as NodeJS.ProcessEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  children.add(child);
  const timer = setTimeout(() => child.kill('SIGKILL'), SPAWN.timeout);
  let stdout = '', stderr = '';
  child.stdout?.on('data', (c: Buffer) => { stdout += c; });
  child.stderr?.on('data', (c: Buffer) => { stderr += c; });
  const done = new Promise<Result>((resolve) => {
    const finish = (code: number) => {
      if (!children.delete(child)) return;
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    };
    child.on('error', () => finish(-1));
    child.on('close', (code) => finish(code ?? -1));
  });
  return { child, done };
}

// The coder's loop arguments for a task in the test's repo.
const loopArgs = (t: Setup) => ['--model', 'vendor-a/model-x', '--node', 'specialists.coder', '--task', t.task, '--role', 'coder', '--loop', '--repo', t.repo];
const oneshotArgs = (t: Setup) => ['--model', 'vendor-a/model-x', '--node', 'specialists.reviewer', '--task', t.task, '--role', 'reviewer', '--oneshot', '--repo', t.repo];

type Ev = { id: string; kind: string; name: string; status: string | null; started: number; ended: number; data: Record<string, unknown> | null; input: string | null; output: string | null };

// The events of the test's one run, in time order, with their texts read from the store.
function eventsOf(t: Setup): Ev[] {
  const [run] = onlyRun(t) as { id: string }[];
  const db = new DatabaseSync(tracePath({ FLOW_TOWER_HOME: t.dir, SQUAD_LEDGER: t.env.SQUAD_LEDGER }), { readOnly: true });
  try {
    const rows = db.prepare(`SELECT e.id, e.kind, e.name, e.status, e.started, e.ended, e.data, ti.body AS input, tw.body AS output
      FROM events e LEFT JOIN texts ti ON ti.hash = e.input LEFT JOIN texts tw ON tw.hash = e.output
      WHERE e.run_id = ? ORDER BY e.started, e.rowid`).all(run.id) as Record<string, unknown>[];
    return rows.map((r) => ({ ...r, data: r.data === null ? null : JSON.parse(String(r.data)) })) as unknown as Ev[];
  } finally {
    db.close();
  }
}

describe('a run records its inputs, its model calls and its tool calls', () => {
  it('a coder run that reads a file then finishes records input role, input task, call, tool, call, report in order', SPAWN, async () => {
    const t = setup('finish', true);
    writeFileSync(join(t.repo, 'notes.txt'), 'hello trace\n');
    const { done } = runSeq(t, [READ_CALL, { role: 'assistant', content: null, tool_calls: FINISH_REPLY.tool_calls }], 'finish', loopArgs(t));
    expect((await done).code).toBe(0);
    const events = eventsOf(t);
    expect(events.map((e) => `${e.kind}${e.kind === 'input' ? ` ${e.name}` : ''}`)).toEqual(['input role', 'input task', 'call', 'tool', 'call', 'report']);
    const [, task, first, tool, last] = events;
    expect(task.input).toBe('Check the trace row.');
    expect(first).toMatchObject({ name: 'vendor-a/model-x', status: 'ok', data: { cost: 0.002, promptTokens: 100, cachedTokens: 40, outputTokens: 20, finishReason: 'stop' } });
    expect(tool).toMatchObject({ name: 'read_file', status: 'ok', data: { target: 'notes.txt' } });
    expect(tool.output).toContain('hello trace');
    expect(last.status).toBe('ok');
    for (const e of events) expect(e.ended).toBeGreaterThanOrEqual(e.started);
  });

  it('a read_file of a missing path records its tool event with status error', SPAWN, async () => {
    const t = setup('finish', true);
    const { done } = runSeq(t, [MISSING_CALL, { role: 'assistant', content: null, tool_calls: FINISH_REPLY.tool_calls }], 'finish', loopArgs(t));
    expect((await done).code).toBe(0);
    expect(eventsOf(t).find((e) => e.kind === 'tool')).toMatchObject({ name: 'read_file', status: 'error', data: { target: 'missing.txt' } });
  });

  it('an HTTP error leaves one call event with status error', SPAWN, async () => {
    const t = setup('finish', true);
    const { done } = runSeq(t, [FINISH_REPLY], 'http', loopArgs(t));
    expect((await done).code).toBe(1);
    const calls = eventsOf(t).filter((e) => e.kind === 'call');
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ status: 'error', data: { error: 'HTTP 402' } });
  });

  it('a tool name the run does not know is recorded as a tool event with status error', SPAWN, async () => {
    const t = setup('finish', true);
    const unknown = { role: 'assistant', content: null, tool_calls: [{ id: 'u1', type: 'function', function: { name: 'bogus', arguments: '{}' } }] };
    const { done } = runSeq(t, [unknown, { role: 'assistant', content: null, tool_calls: FINISH_REPLY.tool_calls }], 'finish', loopArgs(t));
    expect((await done).code).toBe(0);
    expect(eventsOf(t).find((e) => e.kind === 'tool')).toMatchObject({ name: 'bogus', status: 'error', output: 'unknown tool bogus' });
  });

  it('a grep with a pattern git cannot compile records its tool event with status error', SPAWN, async () => {
    const t = setup('finish', true);
    const bad = { role: 'assistant', content: null, tool_calls: [{ id: 'g1', type: 'function', function: { name: 'grep', arguments: JSON.stringify({ pattern: '(' }) } }] };
    const { done } = runSeq(t, [bad, { role: 'assistant', content: null, tool_calls: FINISH_REPLY.tool_calls }], 'finish', loopArgs(t));
    expect((await done).code).toBe(0);
    expect(eventsOf(t).find((e) => e.kind === 'tool')).toMatchObject({ name: 'grep', status: 'error' });
  });

  it('a reviewer run in one request records its input role, input task, one call with the verdict as output, then the report', SPAWN, async () => {
    const t = setup('finish', true);
    const { done } = runSeq(t, [VERDICT], 'finish', oneshotArgs(t));
    expect((await done).code).toBe(0);
    const events = eventsOf(t);
    expect(events.map((e) => e.kind === 'input' ? `input ${e.name}` : e.kind)).toEqual(['input role', 'input task', 'call', 'report']);
    expect(events[2]).toMatchObject({ status: 'ok', output: JSON.stringify({ verdict: 'approve', findings: [] }) });
  });
});

const FINDING_A = { severity: 'high', file: 'src/a.ts:3', quote: 'let x', what: 'x is never reset', why: 'w', fix: 'f' };
const FINDING_B = { severity: 'low', file: 'src/b.ts:9', quote: 'const y', what: 'y is unused', why: 'w', fix: 'f' };
const CHANGES = { role: 'assistant', content: JSON.stringify({ verdict: 'changes', findings: [FINDING_A, FINDING_B] }) };
const reviewerLoopArgs = (t: Setup) => ['--model', 'vendor-a/model-x', '--node', 'specialists.reviewer', '--task', t.task, '--role', 'reviewer', '--loop', '--repo', t.repo];

describe('a reviewer verdict records one finding event per objection', () => {
  it('a oneshot review with two findings leaves findings .1 and .2 with their file and text', SPAWN, async () => {
    const t = setup('finish', true);
    const { done } = runSeq(t, [CHANGES], 'finish', oneshotArgs(t));
    expect((await done).code).toBe(0);
    const findings = eventsOf(t).filter((e) => e.kind === 'finding');
    expect(findings).toMatchObject([
      { id: `${onlyRun(t)[0].id}.1`, name: 'src/a.ts:3', data: FINDING_A },
      { id: `${onlyRun(t)[0].id}.2`, name: 'src/b.ts:9', data: FINDING_B },
    ]);
  });

  it('a loop review whose finish carries two findings leaves findings .1 and .2 with their file and text', SPAWN, async () => {
    const t = setup('finish', true);
    const finish = { role: 'assistant', content: null, tool_calls: [{ id: 'f1', type: 'function', function: { name: 'finish', arguments: JSON.stringify({ report: JSON.stringify({ verdict: 'changes', findings: [FINDING_A, FINDING_B] }) }) } }] };
    const { done } = runSeq(t, [finish], 'finish', reviewerLoopArgs(t));
    expect((await done).code).toBe(0);
    const findings = eventsOf(t).filter((e) => e.kind === 'finding');
    expect(findings).toMatchObject([
      { id: `${onlyRun(t)[0].id}.1`, name: 'src/a.ts:3', data: FINDING_A },
      { id: `${onlyRun(t)[0].id}.2`, name: 'src/b.ts:9', data: FINDING_B },
    ]);
  });

  it('a one-request review records its report event with the text and the verdict', SPAWN, async () => {
    const t = setup('finish', true);
    const { done } = runSeq(t, [VERDICT], 'finish', oneshotArgs(t));
    expect((await done).code).toBe(0);
    expect(eventsOf(t).filter((e) => e.kind === 'report')).toMatchObject([
      { name: 'reviewer', output: JSON.stringify({ verdict: 'approve', findings: [] }), data: { verdict: 'approve' } },
    ]);
  });

  it('a verdict with no findings leaves no finding event', SPAWN, async () => {
    const t = setup('finish', true);
    const { done } = runSeq(t, [VERDICT], 'finish', oneshotArgs(t));
    expect((await done).code).toBe(0);
    expect(eventsOf(t).some((e) => e.kind === 'finding')).toBe(false);
  });
});

describe('a model call cut off while its answer is read is retried once', () => {
  it('an answer that times out while read is asked again, and the second answer finishes the run', SPAWN, async () => {
    const t = setup('finish', true);
    const r = await runSeq(t, [FINISH_REPLY], 'json-once', loopArgs(t)).done;
    expect(r.code).toBe(0);
    expect(readFileSync(t.requests, 'utf8').trim().split('\n')).toHaveLength(2);
    expect(eventsOf(t).filter((e) => e.kind === 'call').map((e) => e.status)).toEqual(['error', 'ok']);
  });

  it('an answer that times out while read on both asks ends the run after two requests', SPAWN, async () => {
    const t = setup('finish', true);
    const r = await runSeq(t, [FINISH_REPLY], 'json-always', loopArgs(t)).done;
    expect(r.code).not.toBe(0);
    expect(readFileSync(t.requests, 'utf8').trim().split('\n')).toHaveLength(2);
  });
});

describe('a finished run records its report as one event after its last call', () => {
  it('a coder loop that finishes leaves one report event with the finish text, after the last call', SPAWN, async () => {
    const t = setup('finish', true);
    const { done } = runSeq(t, [{ role: 'assistant', content: null, tool_calls: FINISH_REPLY.tool_calls }], 'finish', loopArgs(t));
    expect((await done).code).toBe(0);
    const events = eventsOf(t);
    const reports = events.filter((e) => e.kind === 'report');
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ name: 'coder', output: 'Done.\n\nKnown gaps: none' });
    const calls = events.filter((e) => e.kind === 'call');
    expect(reports[0].started).toBeGreaterThanOrEqual(calls[calls.length - 1].ended);
  });
});

describe('a run row says what it sent and which run started it', () => {
  it('two runs of the same task and model have one config_hash; a run with another model has another', SPAWN, async () => {
    const t = setup('finish', true);
    const other = ['--model', 'vendor-b/model-y', '--node', 'specialists.coder', '--task', t.task, '--role', 'coder', '--loop', '--repo', t.repo];
    expect((await runSeq(t, [FINISH_REPLY], 'finish', loopArgs(t)).done).code).toBe(0);
    expect((await runSeq(t, [FINISH_REPLY], 'finish', loopArgs(t)).done).code).toBe(0);
    expect((await runSeq(t, [FINISH_REPLY], 'finish', other).done).code).toBe(0);
    const [first, second, third] = onlyRun(t) as { config_hash: string }[];
    expect(first.config_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(second.config_hash).toBe(first.config_hash);
    expect(third.config_hash).not.toBe(first.config_hash);
  });

  it('a run row names the step it ran in as its phase', SPAWN, async () => {
    const t = setup('finish', true);
    t.env.SQUAD_STEP = '01-one';
    expect((await runSeq(t, [FINISH_REPLY], 'finish', loopArgs(t)).done).code).toBe(0);
    expect(onlyRun(t)).toMatchObject([{ phase: '01-one' }]);
  });

  it('a run and its events carry the tower named by SQUAD_TOWER', SPAWN, async () => {
    const t = setup('finish', true);
    t.env.SQUAD_TOWER = 'Sales Tower';
    expect((await runSeq(t, [FINISH_REPLY], 'finish', loopArgs(t)).done).code).toBe(0);
    expect(onlyRun(t)).toMatchObject([{ tower: 'Sales Tower' }]);
    expect(eventTowers(t)).toEqual(['Sales Tower']);
  });

  it('add records its event in a folder with no squad.json under the default tower, and with a broken one under null', SPAWN, async () => {
    const { SQUAD_TOWER: _tower, ...host } = process.env;
    const add = (t: Setup) => execFileSync('node', [join(process.cwd(), 'tools/squad/trace.mjs'), 'add', '--repo', t.repo, '--job', '5', '--kind', 'check', '--name', 'check', '--status', 'ok'], { env: { ...host, ...t.env } as NodeJS.ProcessEnv });
    const missing = setup('finish', true);
    add(missing);
    expect(eventTowers(missing)).toEqual(['Dev Squad']);
    const broken = setup('finish', true);
    mkdirSync(join(broken.repo, 'tools', 'squad'), { recursive: true });
    writeFileSync(join(broken.repo, 'tools', 'squad', 'squad.json'), '{ not json');
    add(broken);
    expect(eventTowers(broken)).toEqual([null]);
  });

  it('a run started with SQUAD_PARENT_RUN stores that id as its parent_id, and a first run stores none', SPAWN, async () => {
    const t = setup('finish', true);
    expect((await runSeq(t, [FINISH_REPLY], 'finish', loopArgs(t)).done).code).toBe(0);
    t.env.SQUAD_PARENT_RUN = 'lead-42';
    expect((await runSeq(t, [FINISH_REPLY], 'finish', loopArgs(t)).done).code).toBe(0);
    const [first, child] = onlyRun(t) as { parent_id: string | null }[];
    expect(first.parent_id).toBeNull();
    expect(child.parent_id).toBe('lead-42');
  });
});

// A fake model whose answer is the raw SQUAD_MOCK_BODY when set, else a finish reply with SQUAD_MOCK_USAGE as its usage.
const FIXTURE_RAW = `
import { appendFileSync } from 'node:fs';
globalThis.fetch = async (url, init) => {
  appendFileSync(process.env.SQUAD_MOCK_REQUESTS, JSON.stringify({ messages: JSON.parse(init.body).messages }) + '\\n');
  const body = process.env.SQUAD_MOCK_BODY ?? JSON.stringify({ choices: [{ message: JSON.parse(process.env.SQUAD_MOCK_REPLY), finish_reason: 'stop' }], usage: JSON.parse(process.env.SQUAD_MOCK_USAGE) });
  return new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } });
};
`;

// Runs the coder loop with the raw fake model; `env` sets the answer body or its usage.
function runRaw(t: Setup, env: Record<string, string>): Promise<Result> {
  writeFileSync(join(t.dir, 'mock-raw.mjs'), FIXTURE_RAW);
  const { SQUAD_PACE: _pace, FLOW_TOWER_CLI: _cli, ...host } = process.env;
  const child = spawn('node', ['--import', pathToFileURL(join(t.dir, 'mock-raw.mjs')).href, RUN, ...loopArgs(t)], { env: { ...host, ...t.env, ...env } as NodeJS.ProcessEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  children.add(child);
  const timer = setTimeout(() => child.kill('SIGKILL'), SPAWN.timeout);
  let stdout = '', stderr = '';
  child.stdout?.on('data', (c: Buffer) => { stdout += c; });
  child.stderr?.on('data', (c: Buffer) => { stderr += c; });
  return new Promise((resolve) => {
    child.on('close', (code) => {
      children.delete(child);
      clearTimeout(timer);
      resolve({ code: code ?? -1, stdout, stderr });
    });
  });
}

describe('a model answer the run cannot use is still recorded', () => {
  it('an answer that is not JSON is asked again, and both call events leave status error', SPAWN, async () => {
    const t = setup('finish', true);
    await runRaw(t, { SQUAD_MOCK_BODY: 'not json at all' });
    expect(eventsOf(t).filter((e) => e.kind === 'call')).toMatchObject([{ status: 'error' }, { status: 'error' }]);
  });

  it('an answer without usage.cost leaves cost NULL in the run row', SPAWN, async () => {
    const t = setup('finish', true);
    await runRaw(t, { SQUAD_MOCK_USAGE: JSON.stringify({ prompt_tokens: 100, completion_tokens: 20 }) });
    expect(onlyRun(t)).toMatchObject([{ cost: null }]);
  });

  it('an answer with usage.cost 0 leaves 0 in the run row, not NULL', SPAWN, async () => {
    const t = setup('finish', true);
    await runRaw(t, { SQUAD_MOCK_USAGE: JSON.stringify({ cost: 0, prompt_tokens: 100, completion_tokens: 20 }) });
    expect(onlyRun(t)).toMatchObject([{ cost: 0 }]);
  });
});
