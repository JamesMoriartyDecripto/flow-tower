import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { cleanEnv } from './fixtures/clean-env';

/**
 * `stop` against a real `serve` (#565): the server records itself, answers and ends on stop. Unlike the stand-in
 * servers in local-server-stop.test.ts, nothing here is faked. The server runs on a free port with its own temp user folder.
 */
const CLI = resolve('bin/flow-tower.js');
const EXAMPLE = resolve('examples/starters/single-agent');
const home = mkdtempSync(join(tmpdir(), 'flow-tower-real-'));

let serve: ChildProcess | undefined;
afterAll(() => {
  if (serve && serve.exitCode === null && serve.signalCode === null) serve.kill('SIGKILL');
  rmSync(home, { recursive: true, force: true });
});

async function freePort() {
  const probe = createServer();
  await new Promise<void>((r) => probe.listen(0, '127.0.0.1', r));
  const { port } = probe.address() as AddressInfo;
  await new Promise<void>((r) => probe.close(() => r()));
  return port;
}

function run(args: string[]) {
  return new Promise<{ status: number | null; stdout: string; stderr: string }>((resolveRun) => {
    const child = spawn(process.execPath, [CLI, ...args], { env: cleanEnv({ FLOW_TOWER_HOME: home }) });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (status) => resolveRun({ status, stdout, stderr }));
  });
}

async function listedPid(port: number): Promise<number | undefined> {
  const ps = await run(['ps', '--json']);
  const rows = JSON.parse(ps.stdout) as { port: string; pid: number }[];
  return rows.find((r) => r.port === String(port))?.pid;
}

describe('stop a real serve (#565)', () => {
  it('stops a real server, which records itself, answers and ends, and clears its record', { timeout: 60_000 }, async () => {
    const port = await freePort();
    const child = spawn(process.execPath, [CLI, 'serve', EXAMPLE, '--port', String(port), '--no-open'], {
      env: cleanEnv({ FLOW_TOWER_HOME: home }),
      stdio: ['ignore', 'ignore', 'ignore'],
    });
    serve = child;
    const exited = new Promise<void>((r) => child.once('exit', () => r()));

    let pid: number | undefined;
    while (pid === undefined) {
      if (child.exitCode !== null) throw new Error(`serve exited early with code ${child.exitCode}`);
      pid = await listedPid(port);
      if (pid === undefined) await new Promise((r) => setTimeout(r, 200));
    }
    expect(pid).toBe(child.pid);

    const r = await run(['stop', String(port)]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(`stopped the server on port ${port} (pid ${pid})`);
    await exited;
    expect(child.exitCode ?? child.signalCode).not.toBeNull();
    expect(readdirSync(join(home, 'local-servers'))).toEqual([]);
  });
});
