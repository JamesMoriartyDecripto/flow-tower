import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { listLocalServers, writeLocalServer } from '../bin/local-server.js';
import { cleanEnv } from './fixtures/clean-env';

/**
 * `ps` (#565): a recorded server is listed only when its own /api/identity answers with the recorded pid and
 * instance. Loopback test servers on port 0 and temp user folders only; nothing here touches port 5317.
 */
const CLI = resolve('bin/flow-tower.js');
const MAN = resolve('man/flow-tower.1');
const homes: string[] = [];
const newHome = () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-tower-ps-'));
  homes.push(dir);
  return dir;
};
afterAll(() => homes.forEach((d) => rmSync(d, { recursive: true, force: true })));

const servers: Server[] = [];
afterEach(() => { servers.splice(0).forEach((s) => s.close()); });

async function identityServer(identity: { pid: number; instance: string | null }): Promise<string> {
  const server = createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(req.url === '/api/identity' ? identity : {}));
  });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

function deadPid() {
  return new Promise<number>((resolvePid) => {
    const child = spawn(process.execPath, ['-e', '']);
    child.on('exit', () => resolvePid(child.pid as number));
  });
}

function ps(home: string, ...args: string[]) {
  return new Promise<{ status: number | null; stdout: string; stderr: string }>((resolveRun) => {
    const child = spawn(process.execPath, [CLI, 'ps', ...args], { env: cleanEnv({ FLOW_TOWER_HOME: home }) });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (status) => resolveRun({ status, stdout, stderr }));
  });
}

describe('local server list (#565): verified by identity', () => {
  it('lists two running servers, earliest first, each with its port and entries', { timeout: 20_000 }, async () => {
    const home = newHome();
    const first = await identityServer({ pid: process.pid, instance: 'a' });
    const second = await identityServer({ pid: process.pid, instance: 'b' });
    writeLocalServer({ home, url: first, pid: process.pid, instance: 'a', entries: ['/towers/one'] });
    await new Promise((r) => setTimeout(r, 5));
    writeLocalServer({ home, url: second, pid: process.pid, instance: 'b', entries: ['/towers/two'] });

    const listed = await listLocalServers({ home });
    expect(listed.map((r) => r.url)).toEqual([first, second]);
    expect(listed.map((r) => r.entries)).toEqual([['/towers/one'], ['/towers/two']]);
  });

  it('removes a dead record and lists nothing for it', async () => {
    const home = newHome();
    writeLocalServer({ home, url: 'http://127.0.0.1:5434', pid: await deadPid(), instance: 'gone' });
    expect(await listLocalServers({ home })).toEqual([]);
    expect(existsSync(join(home, 'local-servers', '5434.json'))).toBe(false);
  });

  it('removes a record whose pid is alive but whose port is closed, and lists nothing for it', { timeout: 20_000 }, async () => {
    const home = newHome();
    const closed = createServer();
    await new Promise<void>((r) => closed.listen(0, '127.0.0.1', r));
    const port = (closed.address() as AddressInfo).port;
    await new Promise<void>((r) => closed.close(() => r()));
    writeLocalServer({ home, url: `http://127.0.0.1:${port}`, pid: process.pid, instance: 'reused' });
    expect(await listLocalServers({ home })).toEqual([]);
    expect(existsSync(join(home, 'local-servers', `${port}.json`))).toBe(false);
  });

  it('lists a record with no start time with an empty one, and ignores a record whose url is not a url', { timeout: 20_000 }, async () => {
    const home = newHome();
    const url = await identityServer({ pid: process.pid, instance: 'nostart' });
    writeLocalServer({ home, url, pid: process.pid, instance: 'nostart' });
    const file = join(home, 'local-servers', `${new URL(url).port}.json`);
    const record = JSON.parse(readFileSync(file, 'utf8'));
    delete record.startedAt;
    writeFileSync(file, JSON.stringify(record));
    writeFileSync(join(home, 'local-servers', 'bad.json'), JSON.stringify({ url: 'not a url', pid: process.pid }));

    const r = await ps(home, '--json');
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual([expect.objectContaining({ url, startedAt: '' })]);
    expect((await ps(home)).status).toBe(0);
  });

  it('does not list a live pid whose server answers with another instance', { timeout: 20_000 }, async () => {
    const home = newHome();
    const url = await identityServer({ pid: process.pid, instance: 'someone-else' });
    writeLocalServer({ home, url, pid: process.pid, instance: 'recorded' });
    expect(await listLocalServers({ home })).toEqual([]);
  });

  it('does not list a record whose url answers with no identity at all', { timeout: 20_000 }, async () => {
    const home = newHome();
    const url = await identityServer({ pid: process.pid, instance: null });
    writeLocalServer({ home, url, pid: process.pid, instance: 'recorded' });
    expect(await listLocalServers({ home })).toEqual([]);
  });

  it('does not list a legacy record, which carries no instance to verify', async () => {
    const home = newHome();
    writeFileSync(join(home, 'local-server.json'), JSON.stringify({ url: 'http://127.0.0.1:5436', pid: process.pid }));
    expect(await listLocalServers({ home })).toEqual([]);
  });
});

describe('ps command (#565)', () => {
  it('names ps in the command help and the manual', { timeout: 30_000 }, () => {
    const page = spawnSync(process.execPath, [CLI, 'help', 'ps'], { encoding: 'utf8', env: cleanEnv({ FLOW_TOWER_HOME: newHome() }) });
    expect(page.status).toBe(0);
    expect(page.stdout).toContain('usage: flow-tower ps [--json]');
    expect(readFileSync(MAN, 'utf8')).toMatch(/^flow-tower ps$/m);
  });

  it('prints the running servers as JSON with port, entries and start time', { timeout: 20_000 }, async () => {
    const home = newHome();
    const url = await identityServer({ pid: process.pid, instance: 'j' });
    writeLocalServer({ home, url, pid: process.pid, instance: 'j', entries: ['/towers/json'] });

    const r = await ps(home, '--json');
    expect(r.status).toBe(0);
    const [server] = JSON.parse(r.stdout);
    expect(server).toMatchObject({ port: new URL(url).port, url, pid: process.pid, entries: ['/towers/json'] });
    expect(typeof server.startedAt).toBe('string');
  });

  it('says nothing is running and exits 0 when no record exists', async () => {
    const r = await ps(newHome());
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('no flow-tower server is running\n');
    expect(r.stderr).toBe('');
  });

  it('names an unchecked record on stderr and does not say nothing is running', { timeout: 20_000 }, async () => {
    const home = newHome();
    const url = await identityServer({ pid: process.pid, instance: 'someone-else' });
    writeLocalServer({ home, url, pid: process.pid, instance: 'recorded' });

    const table = await ps(home);
    expect(table.status).toBe(0);
    expect(table.stdout).toBe('');
    expect(table.stderr).toBe(`port ${new URL(url).port} is in use, but cannot be checked: a server started by an older flow-tower, with --ingest-only or on a network address, or another program\n`);

    const json = await ps(home, '--json');
    expect(JSON.parse(json.stdout)).toEqual([]);
    expect(json.stderr).toContain(`port ${new URL(url).port} is in use, but cannot be checked`);
  });

  it('prints an empty JSON list when no server runs', async () => {
    const r = await ps(newHome(), '--json');
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual([]);
  });
});
