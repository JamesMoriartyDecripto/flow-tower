import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createServer as createNetServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { identityAt, portAnswers, writeLocalServer } from '../bin/local-server.js';
import { plistText, SERVICE_ENV, unitText } from '../src/cli/service-files.ts';
import { cleanEnv } from './fixtures/clean-env';

/**
 * `stop` (#565): selects recorded servers and terminates only the ones it verifies. Every server here is a child
 * this file started on a free port, with its own temp user folder; nothing touches port 5317 or a real server.
 */
const CLI = resolve('bin/flow-tower.js');
const homes: string[] = [];
const newHome = () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-tower-stop-'));
  homes.push(dir);
  return dir;
};

// A stand-in server: answers /api/identity with its own pid and the instance given on the command line, and
// with `ignore` it survives SIGTERM, as a server stuck in a shutdown would.
const CHILD = `
const { createServer } = require('node:http');
const [instance, mode] = process.argv.slice(1);
if (mode === 'ignore') process.on('SIGTERM', () => {});
const s = createServer((req, res) => {
  if (req.url !== '/api/identity') { res.statusCode = 404; res.end(); return; }
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ pid: process.pid, instance }));
});
s.listen(0, '127.0.0.1', () => console.log(s.address().port));
`;

const children: ChildProcess[] = [];
const servers: Server[] = [];
afterEach(() => { servers.splice(0).forEach((s) => s.close()); });
afterAll(() => {
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
  homes.forEach((d) => rmSync(d, { recursive: true, force: true }));
});

interface Started { child: ChildProcess; pid: number; port: number; url: string }

async function startServer(instance: string, mode = ''): Promise<Started> {
  const child = spawn(process.execPath, ['-e', CHILD, instance, mode], { stdio: ['ignore', 'pipe', 'inherit'] });
  children.push(child);
  const port = await new Promise<number>((resolvePort) => {
    child.stdout?.once('data', (d) => resolvePort(Number(String(d).trim())));
  });
  return { child, pid: child.pid as number, port, url: `http://127.0.0.1:${port}` };
}

function record(home: string, s: Started, { instance, service = false }: { instance: string; service?: boolean }) {
  writeLocalServer({ home, url: s.url, pid: s.pid, instance, entries: ['/towers/stop'], service });
}

const exited = (child: ChildProcess) => new Promise<void>((r) => {
  if (child.exitCode !== null || child.signalCode !== null) return r();
  child.once('exit', () => r());
});

function alive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function stop(home: string, ...args: string[]) {
  return new Promise<{ status: number | null; stdout: string; stderr: string }>((resolveRun) => {
    const child = spawn(process.execPath, [CLI, 'stop', ...args], { env: cleanEnv({ FLOW_TOWER_HOME: home }) });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (status) => resolveRun({ status, stdout, stderr }));
  });
}

describe('stop selects recorded servers (#565)', () => {
  it('stops the sole recorded server and reports the port it freed', { timeout: 30_000 }, async () => {
    const home = newHome();
    const only = await startServer('only');
    record(home, only, { instance: 'only' });

    const r = await stop(home);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(`stopped the server on port ${only.port}`);
    await exited(only.child);
    expect(alive(only.pid)).toBe(false);
  });

  it('refuses an ambiguous selection, lists both servers, and stops neither', { timeout: 30_000 }, async () => {
    const home = newHome();
    const a = await startServer('a');
    const b = await startServer('b');
    record(home, a, { instance: 'a' });
    record(home, b, { instance: 'b' });

    const r = await stop(home);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('more than one flow-tower server runs');
    expect(r.stdout).toContain(String(a.port));
    expect(r.stdout).toContain(String(b.port));
    expect(await identityAt(a.url)).toBeDefined();
    expect(await identityAt(b.url)).toBeDefined();
  });

  it('stops only the server on the named port and leaves the others running', { timeout: 30_000 }, async () => {
    const home = newHome();
    const a = await startServer('a');
    const b = await startServer('b');
    record(home, a, { instance: 'a' });
    record(home, b, { instance: 'b' });

    const r = await stop(home, String(a.port));
    expect(r.status).toBe(0);
    await exited(a.child);
    expect(await identityAt(b.url)).toBeDefined();
  });

  it('stops every recorded server with --all', { timeout: 30_000 }, async () => {
    const home = newHome();
    const a = await startServer('a');
    const b = await startServer('b');
    record(home, a, { instance: 'a' });
    record(home, b, { instance: 'b' });

    const r = await stop(home, '--all');
    expect(r.status).toBe(0);
    await Promise.all([exited(a.child), exited(b.child)]);
    expect(alive(a.pid)).toBe(false);
    expect(alive(b.pid)).toBe(false);
  });

  it('refuses a port that is not a number, and a port with --all, before stopping anything', async () => {
    const home = newHome();
    const r = await stop(home, 'abc');
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/^usage: .+ stop \[<port> \| --all\]\n$/);
    expect((await stop(home, '--all', '5318')).status).toBe(2);
  });

  it('says nothing is running and exits 0 when no record exists', async () => {
    const r = await stop(newHome());
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('no flow-tower server is running\n');
  });
});

describe('stop verifies identity before it signals (#565)', () => {
  it('never signals a pid whose server answers as another instance', { timeout: 30_000 }, async () => {
    const home = newHome();
    const reused = await startServer('someone-else');
    record(home, reused, { instance: 'recorded' });

    const r = await stop(home);
    expect(r.stderr).toContain(`port ${reused.port} is in use, but cannot be checked`);
    expect(alive(reused.pid)).toBe(true);
    expect(await identityAt(reused.url)).toEqual({ pid: reused.pid, instance: 'someone-else' });
  });

  it('names an unrecorded listener on the port and leaves it running', { timeout: 30_000 }, async () => {
    const home = newHome();
    const unrecorded: Server = createServer((req, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(req.url === '/api/identity' ? { pid: process.pid, instance: 'unrecorded' } : {}));
    });
    servers.push(unrecorded);
    await new Promise<void>((r) => unrecorded.listen(0, '127.0.0.1', r));
    const port = (unrecorded.address() as AddressInfo).port;

    const r = await stop(home, String(port));
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`port ${port} is in use by a program flow-tower did not record`);
    expect(await identityAt(`http://127.0.0.1:${port}`)).toBeDefined();
  });

  it('names a plain TCP listener with no record and leaves it running', { timeout: 30_000 }, async () => {
    const home = newHome();
    const tcp = createNetServer((socket) => socket.end());
    await new Promise<void>((r) => tcp.listen(0, '127.0.0.1', r));
    const port = (tcp.address() as AddressInfo).port;
    try {
      const r = await stop(home, String(port));
      expect(r.status).toBe(1);
      expect(r.stderr).toBe(`not stopped: port ${port} is in use by a program flow-tower did not record\n`);
      expect(await portAnswers(`http://127.0.0.1:${port}`)).toBe(true);
    } finally {
      await new Promise<void>((r) => tcp.close(() => r()));
    }
  });

  it('leaves an unchecked server running and exits 1 for stop, stop <port> and stop --all', { timeout: 30_000 }, async () => {
    const home = newHome();
    const other = await startServer('someone-else');
    record(home, other, { instance: 'recorded' });

    for (const args of [[], [String(other.port)], ['--all']]) {
      const r = await stop(home, ...args);
      expect(r.status).toBe(1);
      expect(r.stdout).not.toContain('no flow-tower server is running');
      expect(r.stderr).toContain(`port ${other.port} is in use, but cannot be checked`);
      expect(alive(other.pid)).toBe(true);
    }
  });

  it('stops the verified server, leaves the unchecked one, and exits 0', { timeout: 30_000 }, async () => {
    const home = newHome();
    const verified = await startServer('verified');
    const other = await startServer('someone-else');
    record(home, verified, { instance: 'verified' });
    record(home, other, { instance: 'recorded' });

    const r = await stop(home);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(`stopped the server on port ${verified.port}`);
    expect(r.stderr).toContain(`port ${other.port} is in use, but cannot be checked`);
    await exited(verified.child);
    expect(alive(other.pid)).toBe(true);
  });

  it('a stopped server whose port stays busy after the wait is reported, not hidden', { timeout: 30_000 }, async () => {
    const home = newHome();
    const stuck = await startServer('stuck', 'ignore');
    record(home, stuck, { instance: 'stuck' });

    const r = await stop(home);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`port ${stuck.port} is still occupied five seconds after stopping pid ${stuck.pid}`);
    expect(alive(stuck.pid)).toBe(true);
  });
});

describe('stop warns about service-managed servers (#565)', () => {
  it('a generated service sets the variable that marks its library as service-managed', () => {
    const unit = unitText({ node: '/opt/node', cli: '/x/flow-tower.js', port: 5317 });
    const plist = plistText({ node: '/opt/node', cli: '/x/flow-tower.js', port: 5317, logFile: '/tmp/ft.log' });
    expect(unit).toContain(`Environment=${SERVICE_ENV}=1`);
    expect(plist).toContain(`<key>${SERVICE_ENV}</key>\n    <string>1</string>`);
  });

  it('warns that the service manager may restart it and names flow-tower service uninstall', { timeout: 30_000 }, async () => {
    const home = newHome();
    const managed = await startServer('managed');
    record(home, managed, { instance: 'managed', service: true });

    const r = await stop(home);
    expect(r.stderr).toContain('whose manager may restart it');
    expect(r.stderr).toContain('service uninstall');
    expect(r.status).toBe(0);
    await exited(managed.child);
  });
});
