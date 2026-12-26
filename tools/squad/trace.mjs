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

/** The numbers one chat completion carries: cost, tokens and finish reason. A field the answer lacks is left out. */
export function callData(answer) {
  const usage = answer?.usage ?? {};
  const fields = {
    cost: usage.cost,
    promptTokens: usage.prompt_tokens,
    cachedTokens: usage.prompt_tokens_details?.cached_tokens,
    outputTokens: usage.completion_tokens,
    finishReason: answer?.choices?.[0]?.finish_reason,
  };
  return Object.fromEntries(Object.entries(fields).filter(([, v]) => v != null));
}

/**
 * The run recorder of a squad job. Off unless tracingOn: then every method does nothing. It never throws and never
 * rejects: a store that cannot open warns once and stays off; a failed call is skipped, and the first one warns once.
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
  let warned = false;
  const guard = (fn) => (...args) => {
    try {
      return fn(...args);
    } catch (e) {
      if (!warned) warn(`tracing incomplete: ${e.message}`);
      warned = true;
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
