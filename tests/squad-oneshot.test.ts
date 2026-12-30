import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { oneshotBody, oneshotSystem } from '../tools/squad/oneshot.mjs';

const RUN = 'tools/squad/run.mjs';
const ANSWER = '{"verdict":"approve","findings":[]}';
const SPAWN = { timeout: 60_000 };

type Seen = { method: string; url: string; body: Record<string, unknown> | undefined };

// A stub OpenRouter: the chat endpoint answers once; the batch endpoints answer a batch that is already completed,
// so batchOne never reaches its 30 s poll sleep. Every request is recorded for the assertions.
let server: Server;
let base = '';
let seen: Seen[] = [];
// Set by one test: the batch create answers the "no batch endpoint" refusal that OpenRouter gives some models.
let refuseBatch = false;
// Set by one test: the batch answer carries no usage.cost, as a real batch result does.
let batchNoCost = false;
// 'ok' answers the generation endpoint with a total_cost of 0.0007; 'missing' answers with none.
let genCostMode: 'ok' | 'missing' = 'ok';
// Set by one test: the chat endpoint answers an error whose body echoes the prompt.
let chatFail = false;

beforeAll(async () => {
  server = createServer((req: IncomingMessage, res: ServerResponse) => {
    let raw = '';
    req.on('data', (c: Buffer) => { raw += c; });
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) as Record<string, unknown> : undefined;
      seen.push({ method: req.method ?? '', url: req.url ?? '', body });
      const send = (obj: unknown, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
      if (req.url?.endsWith('/chat/completions') && chatFail) {
        return send({ error: { code: 'insufficient_credits', message: 'echoed-prompt-secret' } }, 402);
      }
      if (req.url?.endsWith('/chat/completions')) {
        return send({ choices: [{ message: { content: ANSWER } }], usage: { cost: 0.0042, prompt_tokens: 100 } });
      }
      if (req.url?.startsWith('/api/v1/generation?id=')) {
        return genCostMode === 'ok' ? send({ data: { total_cost: 0.0007 } }) : send({ data: {} });
      }
      if (req.method === 'POST' && req.url?.endsWith('/batches') && refuseBatch) {
        return send({ error: { message: "Model 'vendor-a/model-x' does not have a :batch endpoint.", code: 400 } }, 400);
      }
      if (req.method === 'POST' && req.url?.endsWith('/batches')) {
        const usage = batchNoCost ? { prompt_tokens: 100 } : { cost: 0.0021, prompt_tokens: 100 };
        return send({
          id: 'batch-1', status: 'completed',
          results: [{ custom_id: 'squad', response: { status_code: 200, body: { id: 'gen-1', choices: [{ message: { content: ANSWER } }], usage } } }],
        });
      }
      send({ id: 'batch-1', status: 'completed' });
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const { port } = server.address() as { port: number };
  base = `http://127.0.0.1:${port}/api/v1`;
});

afterAll(() => new Promise<void>((r) => server.close(() => r())));

type Result = { code: number; stdout: string; stderr: string };

// Async on purpose: the stub lives in this process, so a blocking spawn would deadlock the server.
function run(args: string[], env: Record<string, string> = {}, ledger: string): Promise<Result> {
  const childEnv: Record<string, string> = { ...(process.env as Record<string, string>), OPENROUTER_API_KEY: 'test-key', SQUAD_API_BASE: base, SQUAD_LEDGER: ledger, ...env };
  if (!('SQUAD_PACE' in env)) delete childEnv.SQUAD_PACE;
  return new Promise((resolve) => {
    execFile('node', [RUN, ...args], { env: childEnv, encoding: 'utf8', timeout: 60_000 }, (err, stdout, stderr) => {
      const code = err ? (typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0;
      resolve({ code, stdout, stderr });
    });
  });
}

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'squad-oneshot-'));
  const task = join(dir, 'task.md');
  writeFileSync(task, 'Review this diff: +const x = 1;');
  const ledger = join(dir, 'ledger.jsonl');
  const args = ['--model', 'vendor-a/model-x', '--node', 'specialists.reviewer', '--task', task, '--issue', '169'];
  return { ledger, args };
}

describe('squad --oneshot and --batch', () => {
  it('oneshot: one request with no tools, the answer on stdout, a oneshot ledger line', SPAWN, async () => {
    const { ledger, args } = setup();
    seen = [];
    const r = await run(['--role', 'reviewer', '--oneshot', ...args], {}, ledger);
    expect(r.code).toBe(0);
    expect(r.stdout.split('\n')[0]).toBe('mode: oneshot');
    expect(r.stdout).toContain(ANSWER);
    expect(r.stdout).toMatch(/--- vendor-a\/model-x · 1 step · \$0\.0042/);
    // The role log sits in the logs folder beside the ledger (#453), not beside run.mjs.
    const logPath = /· log (\S+)/.exec(r.stdout)?.[1] ?? '';
    expect(logPath.startsWith(join(dirname(ledger), 'squad-logs') + '/')).toBe(true);
    expect(existsSync(logPath)).toBe(true);
    // The log holds the packed code and the answer, so its folder is private to the user (#459).
    expect(statSync(dirname(logPath)).mode & 0o777).toBe(0o700);

    const chats = seen.filter((s) => s.url.endsWith('/chat/completions'));
    expect(chats).toHaveLength(1);
    expect(chats[0].body).not.toHaveProperty('tools');
    expect(chats[0].body?.usage).toEqual({ include: true });
    expect(JSON.stringify(chats[0].body?.messages)).toContain('You have no tools');

    const row = JSON.parse(readFileSync(ledger, 'utf8').trim().split('\n').at(-1) ?? '{}');
    expect(row).toMatchObject({ mode: 'oneshot', steps: 1, cost: 0.0042, role: 'reviewer', outcome: 'finish', issue: '169' });
  });

  it('coder with --oneshot exits 1 with the reason and makes no request', SPAWN, async () => {
    const { ledger, args } = setup();
    seen = [];
    const r = await run(['--role', 'coder', '--oneshot', ...args], {}, ledger);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('the coder needs tools: --oneshot/--batch are for reviewer, security and lead-judge, --batch for reviewer and security');
    expect(seen).toHaveLength(0);
  });

  it('SQUAD_PACE=relaxed makes a reviewer oneshot: one chat request, no batch call', SPAWN, async () => {
    const { ledger, args } = setup();
    seen = [];
    const r = await run(['--role', 'reviewer', ...args], { SQUAD_PACE: 'relaxed' }, ledger);
    expect(r.code).toBe(0);
    expect(r.stdout.split('\n')[0]).toBe('mode: oneshot (SQUAD_PACE=relaxed)');
    expect(r.stdout).toContain(ANSWER);
    expect(r.stdout).toMatch(/--- vendor-a\/model-x · 1 step · \$0\.0042/);
    expect(seen.filter((s) => s.url.endsWith('/chat/completions'))).toHaveLength(1);
    expect(seen.some((s) => s.url.includes('/batches'))).toBe(false);

    const row = JSON.parse(readFileSync(ledger, 'utf8').trim().split('\n').at(-1) ?? '{}');
    expect(row).toMatchObject({ mode: 'oneshot', steps: 1, outcome: 'finish' });
  });

  it('SQUAD_PACE=overnight makes a reviewer batch, and the batch is deleted', SPAWN, async () => {
    const { ledger, args } = setup();
    seen = [];
    const r = await run(['--role', 'reviewer', ...args], { SQUAD_PACE: 'overnight' }, ledger);
    expect(r.code).toBe(0);
    expect(r.stdout.split('\n')[0]).toBe('mode: batch (SQUAD_PACE=overnight)');
    expect(r.stdout).toContain(ANSWER);
    expect(r.stdout).toMatch(/--- vendor-a\/model-x · 1 step · \$0\.0021 .*\(batch\)/);
    expect(seen.some((s) => s.method === 'DELETE' && s.url.endsWith('/batches/batch-1'))).toBe(true);

    const row = JSON.parse(readFileSync(ledger, 'utf8').trim().split('\n').at(-1) ?? '{}');
    expect(row).toMatchObject({ mode: 'batch', steps: 1, outcome: 'finish' });
  });

  it('an unknown SQUAD_PACE value exits 1 and makes no request', SPAWN, async () => {
    const { ledger, args } = setup();
    seen = [];
    const r = await run(['--role', 'reviewer', ...args], { SQUAD_PACE: 'daily' }, ledger);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('SQUAD_PACE must be now, relaxed or overnight');
    expect(seen).toHaveLength(0);
  });

  it('the coder ignores SQUAD_PACE and runs the tool loop', SPAWN, async () => {
    const { ledger, args } = setup();
    seen = [];
    const r = await run(['--role', 'coder', ...args], { SQUAD_PACE: 'relaxed' }, ledger);
    expect(r.stdout.split('\n')[0]).toBe('mode: loop');
    const chats = seen.filter((s) => s.url.endsWith('/chat/completions'));
    expect(chats[0].body).toHaveProperty('tools');
    expect(seen.some((s) => s.url.includes('/batches'))).toBe(false);
  });

  it('an explicit flag wins over SQUAD_PACE=relaxed', SPAWN, async () => {
    const { ledger, args } = setup();
    seen = [];
    const r = await run(['--role', 'security', '--oneshot', ...args], { SQUAD_PACE: 'relaxed' }, ledger);
    expect(r.stdout.split('\n')[0]).toBe('mode: oneshot');
    expect(seen.some((s) => s.method === 'POST' && s.url.endsWith('/batches'))).toBe(false);
  });

  it('--batch on a model with no batch endpoint falls back to oneshot, one chat request, and the ledger says oneshot', SPAWN, async () => {
    const { ledger, args } = setup();
    seen = [];
    refuseBatch = true;
    try {
      const r = await run(['--role', 'reviewer', '--batch', ...args], {}, ledger);
      expect(r.code).toBe(0);
      expect(r.stdout).toContain('vendor-a/model-x has no batch endpoint: falling back to --oneshot (full price)');
      expect(r.stdout).toContain(ANSWER);
      expect(r.stdout).toMatch(/--- vendor-a\/model-x · 1 step · \$0\.0042 · cache/);
      expect(r.stdout).not.toMatch(/\(batch\)/);
      const chats = seen.filter((s) => s.url.endsWith('/chat/completions'));
      expect(chats).toHaveLength(1);
      const row = JSON.parse(readFileSync(ledger, 'utf8').trim().split('\n').at(-1) ?? '{}');
      expect(row).toMatchObject({ mode: 'oneshot', outcome: 'finish', steps: 1 });
    } finally {
      refuseBatch = false;
    }
  });

  it('a batch with no usage.cost reads the cost from the generation endpoint, and the ledger has it', SPAWN, async () => {
    const { ledger, args } = setup();
    seen = [];
    genCostMode = 'ok';
    batchNoCost = true;
    try {
      const r = await run(['--role', 'reviewer', '--batch', ...args], {}, ledger);
      expect(r.code).toBe(0);
      expect(r.stdout).toMatch(/--- vendor-a\/model-x · 1 step · \$0\.0007 .*\(batch\)/);
      // The generation id is the answer's own id (gen-1 in the stub), not the batch id.
      expect(seen.some((s) => s.url.includes('/generation?id=gen-1'))).toBe(true);
      const row = JSON.parse(readFileSync(ledger, 'utf8').trim().split('\n').at(-1) ?? '{}');
      expect(row).toMatchObject({ mode: 'batch', cost: 0.0007, outcome: 'finish' });
      expect(row).not.toHaveProperty('costUnknown');
    } finally {
      batchNoCost = false;
      genCostMode = 'ok';
    }
  });

  it('a batch whose cost stays unknown records null and costUnknown, and says cost unknown', SPAWN, async () => {
    const { ledger, args } = setup();
    seen = [];
    genCostMode = 'missing';
    batchNoCost = true;
    try {
      const r = await run(['--role', 'reviewer', '--batch', ...args], {}, ledger);
      expect(r.code).toBe(0);
      expect(r.stdout).toMatch(/--- vendor-a\/model-x · 1 step · cost unknown/);
      const row = JSON.parse(readFileSync(ledger, 'utf8').trim().split('\n').at(-1) ?? '{}');
      expect(row).toMatchObject({ mode: 'batch', cost: null, costUnknown: true, outcome: 'finish' });
    } finally {
      batchNoCost = false;
      genCostMode = 'ok';
    }
  });

  it('an unknown --role is refused before any file or request', SPAWN, async () => {
    const { ledger, args } = setup();
    seen = [];
    const r = await run(['--role', '../evil', ...args], {}, ledger);
    expect(r.code).toBe(1);
    expect(seen).toHaveLength(0);
  });

  it('an HTTP error logs the status and a short code, never the provider body', SPAWN, async () => {
    const { ledger, args } = setup();
    seen = [];
    chatFail = true;
    try {
      const r = await run(['--role', 'reviewer', '--oneshot', ...args], {}, ledger);
      expect(r.code).toBe(1);
      expect(r.stdout).toContain('HTTP 402 insufficient_credits');
      expect(r.stdout).not.toContain('echoed-prompt-secret');
    } finally {
      chatFail = false;
    }
  });

  it('--session and the --then follow-ups shape the one request: the session, then the answer and the ask after the task', SPAWN, async () => {
    const { ledger, args } = setup();
    seen = [];
    const then = join(dirname(ledger), 'then.json');
    writeFileSync(then, JSON.stringify([{ said: 'first answer', ask: 'first ask' }, { said: 'second answer', ask: 'second ask' }]));
    const r = await run(['--role', 'reviewer', '--oneshot', '--session', 'judge-9-abcdef12', '--then', then, ...args], {}, ledger);
    expect(r.code).toBe(0);
    const chat = seen.find((s) => s.url.endsWith('/chat/completions'));
    expect(chat?.body?.session_id).toBe('judge-9-abcdef12');
    const messages = chat?.body?.messages as { role: string; content: string }[];
    expect(messages.slice(2)).toEqual([
      { role: 'assistant', content: 'first answer' },
      { role: 'user', content: 'first ask' },
      { role: 'assistant', content: 'second answer' },
      { role: 'user', content: 'second ask' },
    ]);
    expect(messages[1].content).toBe('Review this diff: +const x = 1;');
  });

  it('--then without --oneshot is refused before any request', SPAWN, async () => {
    const { ledger, args } = setup();
    seen = [];
    const then = join(dirname(ledger), 'then.json');
    writeFileSync(then, JSON.stringify([{ said: 'a', ask: 'b' }]));
    const r = await run(['--role', 'reviewer', '--batch', '--then', then, ...args], {}, ledger);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('--session and --then need --oneshot');
    expect(seen).toHaveLength(0);
  });

  it('a --then file that is not a list of {said, ask} strings is refused before any request', SPAWN, async () => {
    const { ledger, args } = setup();
    seen = [];
    const then = join(dirname(ledger), 'then.json');
    writeFileSync(then, JSON.stringify([{ said: 'a', ask: '  ' }]));
    const r = await run(['--role', 'reviewer', '--oneshot', '--then', then, ...args], {}, ledger);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('--then needs a JSON list of {said, ask} strings');
    expect(seen).toHaveLength(0);
  });

  it('the default for a reviewer is one request', SPAWN, async () => {
    const { ledger, args } = setup();
    seen = [];
    const r = await run(['--role', 'reviewer', ...args], {}, ledger);
    expect(r.stdout.split('\n')[0]).toBe('mode: oneshot (default for reviewer)');
    const chats = seen.filter((s) => s.url.endsWith('/chat/completions'));
    expect(chats).toHaveLength(1);
    expect(chats[0].body).not.toHaveProperty('tools');
  });
});

describe('oneshotBody follow-ups', () => {
  it('an empty then gives the body with the system and the task only', () => {
    const body = oneshotBody({ model: 'm', system: 'S', task: 'T', session: 'x', then: [] });
    expect(body.messages).toEqual([{ role: 'system', content: 'S' }, { role: 'user', content: 'T' }]);
  });

  it('adds each said as an assistant message and each ask as a user message, in order, after the task', () => {
    const body = oneshotBody({ model: 'm', system: 'S', task: 'T', session: 'x', then: [{ said: 'A1', ask: 'Q1' }, { said: 'A2', ask: 'Q2' }] });
    expect(body.messages).toEqual([
      { role: 'system', content: 'S' },
      { role: 'user', content: 'T' },
      { role: 'assistant', content: 'A1' },
      { role: 'user', content: 'Q1' },
      { role: 'assistant', content: 'A2' },
      { role: 'user', content: 'Q2' },
    ]);
  });
});

describe('oneshotSystem skills', () => {
  it('an empty skills string gives the same prompt as no argument, and a skills string is appended last', () => {
    const plain = oneshotSystem('reviewer', '/repo');
    expect(oneshotSystem('reviewer', '/repo', undefined, '')).toBe(plain);
    const withSkills = oneshotSystem('reviewer', '/repo', undefined, '\n\nProject skills (apply them where they fit the task):');
    expect(withSkills.startsWith(plain)).toBe(true);
    expect(withSkills.endsWith('Project skills (apply them where they fit the task):')).toBe(true);
  });
});
