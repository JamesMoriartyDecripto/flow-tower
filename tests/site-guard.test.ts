import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterAll, describe, expect, it } from 'vitest';
import { siteGuard } from '../src/server/guard';
import { cleanEnv } from './fixtures/clean-env';

const CLI = resolve('bin/flow-tower.js');

const fakeReq = (url: string, headers: Record<string, string> = {}, method = 'GET') =>
  ({ url, method, headers: { host: '127.0.0.1:5317', ...headers } }) as unknown as IncomingMessage;

/** Runs the guard once: whether it passed the request on, and what it answered otherwise. */
function guard(req: IncomingMessage) {
  const out = { passed: false, status: 200, headers: {} as Record<string, string>, body: '' };
  const res = {
    setHeader: (name: string, value: string) => { out.headers[name] = value; },
    end: (body: string) => { out.body = body; },
    set statusCode(code: number) { out.status = code; },
    get statusCode() { return out.status; },
  };
  siteGuard()(req, res as unknown as ServerResponse, () => { out.passed = true; });
  return out;
}

const CROSS = { 'sec-fetch-site': 'cross-site' };
const NAVIGATE = { ...CROSS, 'sec-fetch-mode': 'navigate' };

describe('site guard on what Vite serves (#521)', () => {
  it('passes any path when no Sec-Fetch headers come with the request (curl, tools)', () => {
    expect(guard(fakeReq('/@id/x')).passed).toBe(true);
    expect(guard(fakeReq('/src/app/main.tsx', {}, 'POST')).passed).toBe(true);
  });

  it('passes same-origin requests to Vite modules', () => {
    expect(guard(fakeReq('/@vite/client', { 'sec-fetch-site': 'same-origin' })).passed).toBe(true);
  });

  it('refuses cross-site requests to modules and files', () => {
    for (const url of ['/@id/x', '/@fs/etc/hosts', '/src/app/main.tsx']) {
      const r = guard(fakeReq(url, CROSS));
      expect(r.passed, url).toBe(false);
      expect(r.status, url).toBe(403);
    }
  });

  it('refuses a no-cors load of the app page, a POST to / and a cross-site /apix', () => {
    expect(guard(fakeReq('/index.html', { ...CROSS, 'sec-fetch-mode': 'no-cors' })).status).toBe(403);
    expect(guard(fakeReq('/', CROSS, 'POST')).status).toBe(403);
    expect(guard(fakeReq('/apix', CROSS)).status).toBe(403);
  });

  it('answers a refusal as JSON that is never cached, with the same message as the API routes', () => {
    const r = guard(fakeReq('/@id/x', CROSS));
    expect(r.headers['Content-Type']).toBe('application/json');
    expect(r.headers['Cache-Control']).toBe('no-store');
    expect(JSON.parse(r.body)).toEqual({ error: 'cross-site requests are refused' });
  });

  it('refuses a cross-site request from another localhost port, as same-site', () => {
    expect(guard(fakeReq('/@id/x', { 'sec-fetch-site': 'same-site' })).status).toBe(403);
  });

  it('refuses a cross-site request whose url does not parse', () => {
    expect(guard(fakeReq('//[', CROSS)).status).toBe(403);
  });

  it('passes a cross-site navigation to the app page, with any query', () => {
    expect(guard(fakeReq('/', NAVIGATE)).passed).toBe(true);
    expect(guard(fakeReq('/?view=map', NAVIGATE)).passed).toBe(true);
    expect(guard(fakeReq('/index.html', NAVIGATE)).passed).toBe(true);
  });

  it('refuses a cross-site navigation to a module or a file', () => {
    expect(guard(fakeReq('/@id/x', NAVIGATE)).status).toBe(403);
  });

  it('passes cross-site requests to the API routes, which check for themselves', () => {
    expect(guard(fakeReq('/api/events', CROSS, 'POST')).passed).toBe(true);
    expect(guard(fakeReq('/v1/logs', CROSS, 'POST')).passed).toBe(true);
  });
});

describe('site guard on a real dev server (#521)', () => {
  const home = mkdtempSync(join(tmpdir(), 'flow-tower-site-guard-'));
  afterAll(() => rmSync(home, { recursive: true, force: true }));

  it('answers 403 to a cross-site module request and 200 without the header', { timeout: 60_000 }, async () => {
    const tower = join(home, 'site.tower.yaml');
    writeFileSync(tower, 'name: Site\nlayers: []\n');
    const port = await new Promise<number>((done) => {
      const probe = createServer().listen(0, '127.0.0.1', () => {
        const { port: free } = probe.address() as { port: number };
        probe.close(() => done(free));
      });
    });
    const child = spawn(process.execPath, [CLI, tower, '--port', String(port), '--no-open'], {
      stdio: 'ignore',
      env: cleanEnv({ FLOW_TOWER_HOME: home }),
    });
    const base = `http://127.0.0.1:${port}/@vite/client`;
    try {
      // Vite takes a moment to listen: poll the unguarded request until it answers.
      for (let i = 0; i < 100; i += 1) {
        try { if ((await fetch(base)).status === 200) break; } catch { /* not listening yet */ }
        await new Promise((r) => setTimeout(r, 300));
      }
      expect((await fetch(base)).status).toBe(200);
      expect((await fetch(base, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status).toBe(403);
      const version = `http://127.0.0.1:${port}/api/version`;
      expect((await fetch(version, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status).toBe(403);
      expect((await fetch(version)).status).toBe(200);
    } finally {
      child.kill();
    }
  });
});
