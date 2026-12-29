import { listLocalServers } from './local-server.js';

/**
 * `flow-tower ps`: the servers this user folder records and that answer as recorded (#565). Prints a table,
 * or the same list as JSON with `json`. Nothing running is not an error.
 */
export async function psCommand({ json, env = process.env }) {
  const servers = (await listLocalServers({ env })).map((r) => ({
    port: new URL(r.url).port, url: r.url, pid: r.pid, startedAt: r.startedAt, entries: r.entries,
  }));
  if (json) {
    console.log(JSON.stringify(servers, null, 2));
    return;
  }
  if (!servers.length) {
    console.log('no flow-tower server is running');
    return;
  }
  console.log(['PORT'.padEnd(7) + 'STARTED'.padEnd(26) + 'ENTRIES', ...servers.map((s) => s.port.padEnd(7) + s.startedAt.padEnd(26) + s.entries.join(' '))].join('\n'));
}
