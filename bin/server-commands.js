import { cliName } from './cli-name.js';
import { usageOf } from './help-table.js';
import { answersAs, identityAt, listLocalServers, localServerStatus } from './local-server.js';

const WAIT_MS = 5000;
const POLL_MS = 100;

/** The fields `ps` and `stop` show for one recorded server. The port is a string, as the url names it. */
function toRow(r) {
  return { port: new URL(r.url).port, url: r.url, pid: r.pid, startedAt: r.startedAt, entries: r.entries };
}

function printTable(rows) {
  console.log(['PORT'.padEnd(7) + 'STARTED'.padEnd(26) + 'ENTRIES', ...rows.map((s) => s.port.padEnd(7) + s.startedAt.padEnd(26) + s.entries.join(' '))].join('\n'));
}

/**
 * `flow-tower ps`: the servers this user folder records and that answer as recorded (#565). Prints a table,
 * or the same list as JSON with `json`. Nothing running is not an error.
 */
export async function psCommand({ json, env = process.env }) {
  const servers = (await listLocalServers({ env })).map(toRow);
  if (json) {
    console.log(JSON.stringify(servers, null, 2));
    return;
  }
  if (!servers.length) {
    console.log('no flow-tower server is running');
    return;
  }
  printTable(servers);
}

const isPort = (text) => /^\d+$/.test(text) && Number(text) >= 1 && Number(text) <= 65535;

/** Polls until nothing answers at the url, or the five-second wait runs out. */
async function waitForFree(url) {
  const deadline = Date.now() + WAIT_MS;
  while (await identityAt(url) !== undefined) {
    if (Date.now() >= deadline) return false;
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  return true;
}

/**
 * Stops one verified server: the identity is checked again right before the signal, so a pid reused since the
 * listing is never signalled. A service-managed server gets a warning, since its manager may restart it.
 */
async function stopOne(record, env) {
  const { port } = toRow(record);
  if (!(await answersAs(record))) {
    console.error(`not stopped: port ${port} no longer answers as pid ${record.pid}`);
    return false;
  }
  if (record.service) {
    console.error(`warning: port ${port} is run by a service, whose manager may restart it. To keep it stopped: ${cliName({ env })} service uninstall`);
  }
  try {
    process.kill(record.pid, 'SIGTERM');
  } catch (err) {
    // ESRCH: the server exited on its own since the check, which is what stop wants.
    if (err.code !== 'ESRCH') {
      console.error(`not stopped: could not signal pid ${record.pid} (${err.code ?? err.message})`);
      return false;
    }
  }
  if (!(await waitForFree(record.url))) {
    console.error(`port ${port} is still occupied five seconds after stopping pid ${record.pid}`);
    return false;
  }
  console.log(`stopped the server on port ${port} (pid ${record.pid})`);
  return true;
}

/**
 * `flow-tower stop [<port> | --all]` (#565): stops the sole recorded server, the one on a port, or every one.
 * Exits 0 when nothing is left running, 1 when the selection is ambiguous or a server could not be stopped,
 * and 2 for a bad argument. A listener with no record, or whose identity does not match its record, is named and left alone.
 */
export async function stopCommand({ args, all = false, env = process.env }) {
  const [port, ...extra] = args;
  if (extra.length || (all && port !== undefined) || (port !== undefined && !isPort(port))) {
    console.error(usageOf('stop', cliName({ env })));
    return 2;
  }
  const wanted = port === undefined ? undefined : String(Number(port));
  const onPort = (r) => wanted === undefined || toRow(r).port === wanted;
  const servers = (await localServerStatus({ env })).filter(onPort);
  const live = servers.filter((r) => r.verified);
  if (wanted === undefined && !all && live.length > 1) {
    console.error('more than one flow-tower server runs: name a port, or stop --all');
    printTable(live.map(toRow));
    return 1;
  }
  for (const r of servers.filter((s) => !s.verified)) {
    console.error(`not stopped: port ${toRow(r).port} answers as another server than pid ${r.pid} was recorded with, or not at all`);
  }
  if (!live.length) {
    if (wanted !== undefined && await identityAt(`http://127.0.0.1:${wanted}`) !== undefined) {
      console.error(`not stopped: port ${wanted} has a server with no record, so it is not one this user folder started`);
      return 1;
    }
    console.log(wanted === undefined ? 'no flow-tower server is running' : `no flow-tower server is running on port ${wanted}`);
    return 0;
  }
  const results = await Promise.all(live.map((r) => stopOne(r, env)));
  return results.every(Boolean) ? 0 : 1;
}
