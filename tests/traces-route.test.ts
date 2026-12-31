import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { tracesHandler } from '../src/server/traces.ts';
import type { ResolvedTower } from '../src/core/types.ts';
// The runner's helper is plain .mjs with no types; the test imports it directly.
import { openStore } from '../tools/squad/trace-store.mjs';

/**
 * GET /api/traces (#525). A fake res drives the handler directly, like tests/pdf-route.test.ts does; the req
 * carries real headers and a socket address, so the remote check reads what a real request would carry. The
 * store is written through the real runner helper, so the route reads what a run really leaves behind.
 */
type Req = { method: string; url: string; headers: Record<string, string>; socket: { remoteAddress: string } };
interface Sent { status: number; headers: Record<string, string>; body: string }

const LOOPBACK = '127.0.0.1';
const NO_REPOS = () => ({});
const request = (method: string, url: string, headers: Record<string, string> = {}, remoteAddress = LOOPBACK): Req => ({
  method,
  url,
  headers,
  socket: { remoteAddress },
});
const get = (url: string, headers: Record<string, string> = {}, remoteAddress = LOOPBACK) => request('GET', url, headers, remoteAddress);

function call(handler: (req: IncomingMessage, res: ServerResponse) => void, req: Req): Promise<Sent> {
  const sent: Sent = { status: 0, headers: {}, body: '' };
  return new Promise((done) => {
    const res = {
      statusCode: 0,
      setHeader(name: string, value: string | number) { sent.headers[name] = String(value); },
      end(this: { statusCode: number }, body?: string) {
        sent.status = this.statusCode;
        sent.body = body ?? '';
        done(sent);
      },
    } as unknown as ServerResponse;
    handler(req as unknown as IncomingMessage, res);
  });
}

const T0 = Date.UTC(2025, 0, 1);
const PROMPT = 'the prompt';
const ANSWER = 'the answer';
const sha = (text: string) => createHash('sha256').update(text).digest('hex');

const dirs: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'traces-route-'));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Writes one job (project p, job 7) with a run and a tool event that carries a prompt and an answer. */
async function seed(path: string): Promise<void> {
  const store = await openStore(path, T0);
  store.startRun({ id: 'r1', source: 'squad', project: 'p', job: 7, agent: 'coder', started: T0 });
  store.addEvent({ id: 'e1', source: 'squad', runId: 'r1', project: 'p', job: 7, kind: 'tool', name: 'read', started: T0 + 10, ended: T0 + 20, input: PROMPT, output: ANSWER });
  store.endRun('r1', { ended: T0 + 30, outcome: 'finish', cost: 0.25, promptTokens: 3, cachedTokens: 0, outputTokens: 4 });
  store.close();
}

describe('traces route: the list (#525)', () => {
  it('lists the jobs of the store as JSON with no-store and nosniff', async () => {
    const path = join(tempDir(), 'runs.db');
    await seed(path);
    const res = await call(tracesHandler(path, NO_REPOS), get('/'));

    expect(res.status).toBe(200);
    expect(res.headers['Content-Type']).toBe('application/json');
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(res.headers['X-Content-Type-Options']).toBe('nosniff');
    expect(JSON.parse(res.body).jobs).toEqual([
      { source: 'squad', tower: null, project: 'p', job: '7', start: T0, end: T0 + 30, runs: 1, cost: 0.25, failed: 0 },
    ]);
  });

  it('gives each job the tower of its runs, and lists the tower of its rows', async () => {
    const path = join(tempDir(), 'runs.db');
    const store = await openStore(path, T0);
    store.startRun({ id: 'r1', source: 'squad', tower: 'Sales', project: 'p', job: 9, agent: 'coder', started: T0 });
    store.addEvent({ id: 'e1', source: 'squad', tower: 'Sales', project: 'p', job: 9, kind: 'tool', name: 'read', started: T0 + 1, ended: T0 + 2 });
    store.close();
    const res = await call(tracesHandler(path, NO_REPOS), get('/'));

    expect(JSON.parse(res.body).jobs).toEqual([
      expect.objectContaining({ project: 'p', job: '9', tower: 'Sales' }),
    ]);
  });

  it('answers the repos of the loaded towers next to the jobs', async () => {
    const path = join(tempDir(), 'runs.db');
    await seed(path);
    const res = await call(tracesHandler(path, () => ({ 'sales.tower': 'flow-tower' })), get('/'));

    expect(JSON.parse(res.body)).toMatchObject({ repos: { 'sales.tower': 'flow-tower' } });
  });

  it('answers an empty list when the store is missing', async () => {
    const path = join(tempDir(), 'runs.db');
    const res = await call(tracesHandler(path, NO_REPOS), get('/'));

    expect(res.status).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ jobs: [], repos: {} });
  });

  it('answers 500 with no detail of the error when the store is not a database', async () => {
    const path = join(tempDir(), 'runs.db');
    writeFileSync(path, 'this is not sqlite');
    const res = await call(tracesHandler(path, NO_REPOS), get('/'));

    expect(res.status).toBe(500);
    expect(JSON.parse(res.body)).toEqual({ error: 'the records cannot be read' });
  });
});

describe('traces route: one job and its text (#525)', () => {
  it('answers the job built from its rows, with a job that has no events as 404', async () => {
    const path = join(tempDir(), 'runs.db');
    await seed(path);
    const handler = tracesHandler(path, NO_REPOS);
    const job = await call(handler, get('/job?source=squad&project=p&job=7'));

    expect(job.status).toBe(200);
    expect(JSON.parse(job.body)).toMatchObject({ id: 'p #7', source: 'squad', project: 'p', job: '7' });
    expect((await call(handler, get('/job?source=squad&project=p&job=99'))).status).toBe(404);
  });

  it('answers a job that has runs but no events as 200, not 404', async () => {
    const path = join(tempDir(), 'runs.db');
    const store = await openStore(path, T0);
    store.startRun({ id: 'r1', source: 'squad', project: 'p', job: 8, agent: 'coder', started: T0 });
    store.endRun('r1', { ended: T0 + 5, outcome: 'finish' });
    store.close();
    const job = await call(tracesHandler(path, NO_REPOS), get('/job?source=squad&project=p&job=8'));

    expect(job.status).toBe(200);
    expect(JSON.parse(job.body)).toMatchObject({ id: 'p #8', phases: [{ name: 'Build', kind: 'work' }] });
  });

  it('answers a malformed URL with an error status and goes on serving the next request', async () => {
    const path = join(tempDir(), 'runs.db');
    await seed(path);
    const handler = tracesHandler(path, NO_REPOS);
    const bad = await call(handler, get('//'));
    expect([400, 500]).toContain(bad.status);
    expect((await call(handler, get('/'))).status).toBe(200);
  });

  it('answers 500 for a job when the store is not a database', async () => {
    const path = join(tempDir(), 'runs.db');
    writeFileSync(path, 'this is not sqlite');
    const job = await call(tracesHandler(path, NO_REPOS), get('/job?source=squad&project=p&job=7'));

    expect(job.status).toBe(500);
    expect(JSON.parse(job.body)).toEqual({ error: 'the records cannot be read' });
  });

  it('answers the stored text of a hash as text/plain, 400 for a bad hash and 404 for a hash that is gone', async () => {
    const path = join(tempDir(), 'runs.db');
    await seed(path);
    const handler = tracesHandler(path, NO_REPOS);
    const text = await call(handler, get(`/text?hash=${sha(ANSWER)}`));

    expect(text.status).toBe(200);
    expect(text.headers['Content-Type']).toBe('text/plain; charset=utf-8');
    expect(text.body).toBe(ANSWER);
    expect((await call(handler, get('/text?hash=abc'))).status).toBe(400);
    expect((await call(handler, get(`/text?hash=${'f'.repeat(64)}`))).status).toBe(404);
  });
});

describe('traces route: the phases of a job come from its tower (#588)', () => {
  it('starts a job whose node declares the plan stage with the phase Plan', async () => {
    const path = join(tempDir(), 'runs.db');
    const store = await openStore(path, T0);
    store.startRun({ id: 'r1', source: 'squad', tower: 'Shop', node: 'main.planner', project: 'p', job: 11, agent: 'planner', started: T0 });
    store.endRun('r1', { ended: T0 + 5, outcome: 'finish' });
    store.close();
    const planner = { name: 'Shop', layers: [{ nodes: [{ key: 'main.planner', ops: { stage: 'plan' } }] }] } as unknown as ResolvedTower;
    const job = await call(tracesHandler(path, NO_REPOS, () => [planner]), get('/job?source=squad&project=p&job=11'));

    expect(JSON.parse(job.body)).toMatchObject({ phases: [{ name: 'Plan', kind: 'plan' }] });
  });
});

describe('traces route: who may read (#525)', () => {
  it('serves a request from this machine, over loopback IPv4 and IPv6', async () => {
    const path = join(tempDir(), 'runs.db');
    await seed(path);
    const handler = tracesHandler(path, NO_REPOS);

    expect((await call(handler, get('/', {}, '127.0.0.1'))).status).toBe(200);
    expect((await call(handler, get('/', {}, '::ffff:127.0.0.1'))).status).toBe(200);
  });

  it('refuses a request from another machine with 403, so no repo name leaves it', async () => {
    const path = join(tempDir(), 'runs.db');
    await seed(path);
    const res = await call(tracesHandler(path, () => ({ 'sales.tower': 'flow-tower' })), get('/', {}, '192.168.1.20'));

    expect(res.status).toBe(403);
    expect(res.body).not.toContain('flow-tower');
    expect(JSON.parse(res.body).error).toBe('the traces are for this machine only');
  });

  it('refuses a request forwarded from another machine, whatever its socket says', async () => {
    const path = join(tempDir(), 'runs.db');
    await seed(path);
    const forwarded = await call(tracesHandler(path, NO_REPOS), get('/', { 'x-forwarded-for': '203.0.113.9' }));

    expect(forwarded.status).toBe(403);
  });

  it('refuses a cross-site request with 403, and a non-GET with 405 and Allow', async () => {
    const path = join(tempDir(), 'runs.db');
    await seed(path);
    const handler = tracesHandler(path, NO_REPOS);
    const cross = await call(handler, get('/', { origin: 'http://evil.example' }));
    expect(cross.status).toBe(403);

    const post = await call(handler, request('POST', '/'));
    expect(post.status).toBe(405);
    expect(post.headers.Allow).toBe('GET');
  });
});
