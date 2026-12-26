import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { ledgerPath } from './ledger.mjs';
import { openStore } from './trace-store.mjs';

const OFF = { on: false, startRun() {}, endRun() {}, event() {}, close() {} };
const userHome = (env) => env.FLOW_TOWER_HOME || join(homedir(), '.config', 'flow-tower');

// One pass over JSONC. A string is matched first, so a `//` or a comma inside it is kept.
const JSONC = /("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\/|,(?=\s*[}\]])/g;

/** runs.db beside the cost ledger, so a test that sets SQUAD_LEDGER never writes the user's database. */
export function tracePath(env) {
  return join(dirname(ledgerPath(env)), 'runs.db');
}

/** True only when config.json in the user folder sets `"tracing": true`. A missing, unreadable or other value is off. */
export function tracingOn(env) {
  try {
    const text = readFileSync(join(userHome(env), 'config.json'), 'utf8');
    return JSON.parse(text.replace(JSONC, (m, string) => string ?? '')).tracing === true;
  } catch {
    return false;
  }
}

/**
 * The run recorder of a squad job. Off unless tracingOn: then every method does nothing. It never throws and never
 * rejects: a store that cannot open warns once and stays off; a failure later warns once and stops recording.
 */
export async function openTrace(env, base, warn = console.error) {
  if (!tracingOn(env)) return OFF;
  let store;
  try {
    store = await openStore(tracePath(env));
  } catch (e) {
    warn(`tracing off: ${e.message}`);
    return OFF;
  }
  let stopped = false;
  const guard = (fn) => (...args) => {
    if (stopped) return undefined;
    try {
      return fn(...args);
    } catch (e) {
      stopped = true;
      warn(`tracing stopped: ${e.message}`);
      return undefined;
    }
  };
  return {
    on: true,
    startRun: guard((run) => store.startRun({ ...run, ...base })),
    endRun: guard((id, fields) => store.endRun(id, fields)),
    event: guard((e) => store.addEvent({ ...e, ...base })),
    close: guard(() => store.close()),
  };
}
