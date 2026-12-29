import { cliName } from './cli-name.js';
import { usageOf } from './help-table.js';
import { answersAs, localServerStatus, portAnswers } from './local-server.js';

const WAIT_MS = 5000;
const POLL_MS = 100;

function toRow(r) {
  return { port: new URL(r.url).port, url: r.url, pid: r.pid, startedAt: r.startedAt, entries: r.entries };
}

function printTable(rows) {
  console.log(['PORT'.padEnd(7) + 'STARTED'.padEnd(26) + 'ENTRIES', ...rows.map((s) => s.port.padEnd(7) + s.startedAt.padEnd(26) + s.entries.join(' '))].join('\n'));
}

const uncheckedPhrase = (port) => `port ${port} is in use, but cannot be checked: a server started by an older flow-tower, with --ingest-only or on a network address, or another program`;

/**
 * `flow-tower ps`: the servers this user folder records and that answer as recorded (#565). Prints a table,
 * or the same list as JSON with `json`. A port in use that cannot be checked is named on stderr. Nothing running is not an error.
 */
export async function psCommand({ json, env = process.env }) {
  const statuses = await localServerStatus({ env });
  for (const r of statuses.filter((s) => !s.verified)) console.error(uncheckedPhrase(toRow(r).port));
  const servers = statuses.filter((s) => s.verified).map(toRow);
  if (json) {
    console.log(JSON.stringify(servers, null, 2));
    return;
  }
  if (!statuses.length) {
    console.log('no flow-tower server is running');
    return;
  }
  if (servers.length) printTable(servers);
}

const isPort = (text) => /^\d+$/.test(text) && Number(text) >= 1 && Number(text) <= 65535;

async function waitForFree(url) {
  const deadline = Date.now() + WAIT_MS;
  while (await portAnswers(url)) {
    if (Date.now() >= deadline) return false;
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  return true;
}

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
 * and 2 for a bad argument. A port in use that cannot be checked is named and never signalled.
 */
export async function stopCommand({ args, all = false, env = process.env }) {
  const [port, ...extra] = args;
  if (extra.length || (all && port !== undefined) || (port !== undefined && !isPort(port))) {
    console.error(usageOf('stop', cliName({ env })));
    return 2;
  }
  const wanted = port === undefined ? undefined : String(Number(port));
  const onPort = (r) => wanted === undefined || toRow(r).port === wanted;
  const found = (await localServerStatus({ env })).filter(onPort);
  const live = found.filter((r) => r.verified);
  const unchecked = found.filter((r) => !r.verified);
  for (const r of unchecked) console.error(`not stopped: ${uncheckedPhrase(toRow(r).port)}. Stop it from its own terminal`);
  if (wanted === undefined && !all && live.length > 1) {
    console.error('more than one flow-tower server runs: name a port, or stop --all');
    printTable(live.map(toRow));
    return 1;
  }
  if (!found.length) {
    if (wanted !== undefined && (await Promise.all([portAnswers(`http://127.0.0.1:${wanted}`), portAnswers(`http://[::1]:${wanted}`)])).some(Boolean)) {
      console.error(`not stopped: port ${wanted} is in use by a program flow-tower did not record`);
      return 1;
    }
    console.log(wanted === undefined ? 'no flow-tower server is running' : `no flow-tower server is running on port ${wanted}`);
    return 0;
  }
  const uncheckedSelected = unchecked.length > 0 && (wanted !== undefined || all || !live.length);
  const results = await Promise.all(live.map((r) => stopOne(r, env)));
  return results.every(Boolean) && !uncheckedSelected ? 0 : 1;
}
