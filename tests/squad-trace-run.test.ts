import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
      role: 'coder', model: 'vendor-a/model-x', node: 'specialists.coder', commit_sha: t.commit,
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
