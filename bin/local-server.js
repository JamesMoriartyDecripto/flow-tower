/**
 * The local server records (#187, #565): a running `serve` writes its url, pid, start time and served entries
 * into the user folder, one file per port, so `emit` and `simulate` find a port without a --url. Plain JS,
 * like config-file.js, because `emit` runs on every hook call and must not start a second Node just to read these.
 *
 * Known limits: a pid reused by another process reads as alive, so the record then names a dead url until
 * that process ends. `emit` never falls back to 5317 on its own, on purpose: another server may listen there.
 * The earliest live record wins, so a server started later is only chosen once the earlier ones have exited.
 */
import { randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { readObject } from './config-file.js';

/**
 * The record a server from before #565 wrote: one file for the whole user folder. Still read, so a server
 * started before this change keeps being discovered; it is removed by clearLocalServer like any other record.
 */
export const localServerFile = (home) => join(home, 'local-server.json');

const recordsDir = (home) => join(home, 'local-servers');

const userHome = (env) => env.FLOW_TOWER_HOME || join(homedir(), '.config', 'flow-tower');

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM'; // the pid exists under another user: alive for us
  }
}

function portOf(url) {
  try {
    return new URL(url).port || undefined;
  } catch {
    return undefined;
  }
}

function readRecords(home) {
  let names = [];
  try { names = readdirSync(recordsDir(home)).filter((n) => n.endsWith('.json')); } catch { /* no records yet */ }
  const files = [...names.map((n) => join(recordsDir(home), n)), localServerFile(home)];
  return files
    .map((file) => ({ file, ...readObject(file) }))
    .filter((r) => typeof r.url === 'string' && r.url.trim() && Number.isInteger(r.pid) && portOf(r.url.trim()))
    .map((r) => ({
      file: r.file,
      url: r.url.trim(),
      pid: r.pid,
      instance: r.instance,
      service: r.service === true,
      startedAt: typeof r.startedAt === 'string' ? r.startedAt : '',
      entries: Array.isArray(r.entries) ? r.entries.filter((e) => typeof e === 'string') : [],
    }))
    .sort((a, b) => (Date.parse(a.startedAt) || 0) - (Date.parse(b.startedAt) || 0));
}

/** Whether a TCP connection to the host and port of a url opens within 1.5 s. Never throws. */
export function portAnswers(url) {
  return new Promise((resolve) => {
    let socket;
    try {
      const { hostname, port } = new URL(url);
      socket = connect({ host: hostname.replace(/^\[(.*)\]$/, '$1'), port: Number(port) });
    } catch {
      resolve(false);
      return;
    }
    const done = (open) => { socket.destroy(); resolve(open); };
    socket.setTimeout(1500, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

/** Records the url, pid and served entries of a server this process runs, in its own file for its port. Never throws. */
export function writeLocalServer({ home = userHome(process.env), url, pid, instance, entries = [], service = false }) {
  try {
    // Owner only: `stop` trusts the records, so no other account may list or add one.
    mkdirSync(recordsDir(home), { recursive: true, mode: 0o700 });
    // The file names a local port and a pid, nothing secret, but it is still the user's own: owner only.
    writeFileSync(join(recordsDir(home), `${new URL(url).port}.json`), JSON.stringify({ url, pid, instance, service, startedAt: new Date().toISOString(), entries }), { mode: 0o600 });
  } catch { /* read-only home: emit falls back to the default url */ }
}

/** Removes the records this pid wrote, and only those: a second server's record names its own pid. Never throws. */
export function clearLocalServer({ home = userHome(process.env), pid }) {
  try {
    for (const record of readRecords(home)) {
      if (record.pid === pid) rmSync(record.file, { force: true });
    }
  } catch { /* nothing to clear */ }
}

/** The identity /api/identity returns at a url ({ pid, instance }), or undefined when nothing answers there. Never throws. */
export async function identityAt(url) {
  try {
    const res = await fetch(`${url}/api/identity`, { signal: AbortSignal.timeout(1500) });
    return res.ok ? await res.json() : undefined;
  } catch {
    return undefined;
  }
}

/** Whether the server at a record's url answers /api/identity with that record's pid and instance. Never throws. */
export async function answersAs(record) {
  if (typeof record.instance !== 'string') return false;
  const identity = await identityAt(record.url);
  return identity?.pid === record.pid && identity?.instance === record.instance;
}

/**
 * Every recorded server whose pid is alive and whose port answers, earliest first, each with `verified`: whether it
 * answers as recorded (#565). A record whose pid is gone, or whose port does not answer (the pid was reused), is
 * removed. A live port that does not answer as recorded is kept, unverified: it proves nothing about which server it is.
 */
export async function localServerStatus({ env = process.env, home = userHome(env) } = {}) {
  const records = readRecords(home);
  const candidates = records.filter((r) => isAlive(r.pid));
  const answering = await Promise.all(candidates.map((r) => portAnswers(r.url)));
  const alive = candidates.filter((_, i) => answering[i]);
  for (const record of records.filter((r) => !alive.includes(r))) {
    try { rmSync(record.file, { force: true }); } catch { /* already gone or read-only: listed as dead next time */ }
  }
  const verified = await Promise.all(alive.map((r) => answersAs(r)));
  return alive.map((r, i) => ({ ...r, verified: verified[i] }));
}

/** The recorded servers that answer as their record says, earliest first (#565). */
export async function listLocalServers(options) {
  return (await localServerStatus(options)).filter((r) => r.verified);
}

/**
 * The url of the earliest recorded local server whose pid is still alive. A stale record (the server was
 * killed without cleanup) is skipped, so emit falls back to the default when none is live.
 */
export function localServerUrl({ env = process.env, home = userHome(env) } = {}) {
  return readRecords(home).find((r) => isAlive(r.pid))?.url;
}

/**
 * Records where this server listens, then clears its record on exit. Called once `serve` is listening.
 * Each server has its own record, so a second one never takes over the first one's.
 */
export function recordLocalServer({ env, bindHost, port, entries }) {
  const home = userHome(env);
  // A wildcard bind is reached on loopback; IPv6 literals need brackets in a URL.
  const recordHost = bindHost === '0.0.0.0' || bindHost === '::' ? '127.0.0.1' : bindHost.includes(':') ? `[${bindHost}]` : bindHost;
  const instance = randomUUID();
  env.FLOW_TOWER_INSTANCE = instance;
  writeLocalServer({ home, url: `http://${recordHost}:${port}`, pid: process.pid, instance, entries, service: env.FLOW_TOWER_SERVICE === '1' });
  // Clearing on exit keeps the record from naming a dead port; the signal handlers only add the clear, then exit
  // with the conventional code (Node's default for these signals, which a handler would otherwise replace).
  process.on('exit', () => clearLocalServer({ home, pid: process.pid }));
  for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143]]) {
    process.once(sig, () => { clearLocalServer({ home, pid: process.pid }); process.exit(code); });
  }
}
