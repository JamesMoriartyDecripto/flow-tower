import { readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { ledgerPath, projectOf } from './ledger.mjs';
import { openStore } from './trace-store.mjs';
import { loadConfig } from './config.mjs';
import { redact } from './redact.mjs';

/** The system name every row of this recorder carries, so a trace store shared with other systems reads apart. */
export const SOURCE = 'dev-squad';
const OFF = { on: false, startRun() {}, endRun() {}, event() {}, close() {} };
const userHome = (env) => env.FLOW_TOWER_HOME || join(homedir(), '.config', 'flow-tower');

/** The tower a record names: SQUAD_TOWER, else the project's config tower, else null. A config that cannot be read gives null. */
export function towerName(env, repo) {
  if (env.SQUAD_TOWER) return env.SQUAD_TOWER;
  try { return loadConfig(repo).tower; } catch { return null; }
}

/** The id of a finding: the run that gave the verdict, then the finding's place in it, counted from 1. */
export const findingId = (runId, place) => `${runId}.${place}`;

/** The sha256 of the model, the system text and the tools a run sends: equal for runs that sent the same three. */
export function configHash({ model, system, tools }) {
  return createHash('sha256').update(JSON.stringify({ model, system, tools })).digest('hex');
}

// Two passes over JSONC: comments go first, so a comma followed by a comment still counts as trailing. A string is
// matched first in each pass, so a `//`, a `/*` or a comma inside it is kept.
const JSONC_COMMENT = /("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g;
const JSONC_TRAILING_COMMA = /("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g;
const keepStrings = (m, string) => string ?? '';

/** runs.db beside the cost ledger, so a test that sets SQUAD_LEDGER never writes the user's database. */
export function tracePath(env) {
  return join(dirname(ledgerPath(env)), 'runs.db');
}

/** True only when config.json in the user folder sets `"tracing": true`. A missing, unreadable or other value is off. */
export function tracingOn(env) {
  try {
    const text = readFileSync(join(userHome(env), 'config.json'), 'utf8');
    const bare = text.replace(JSONC_COMMENT, keepStrings).replace(JSONC_TRAILING_COMMA, keepStrings);
    return JSON.parse(bare).tracing === true;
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
  const scope = { ...base, source: SOURCE };
  return {
    on: true,
    startRun: guard((run) => store.startRun({ ...run, ...scope })),
    endRun: guard((id, fields) => store.endRun(id, fields)),
    event: guard((e) => store.addEvent({ ...e, ...scope })),
    close: guard(() => store.close()),
  };
}

// ---- command line ----
// steps.sh calls `add` after each check and commit. The call never fails the chain: it exits 0 on every path.
const USAGE = 'usage: node tools/squad/trace.mjs add --repo <path> --job <n> --kind check|commit --name <text> --status ok|error [--started <ms>] [--phase <phase>] [--tower <name>] [--output-file <path>] [--commit <sha>]';
const KINDS = ['check', 'commit'];
const STATUSES = ['ok', 'error'];
const OUTPUT_MAX = 40_000;

function argOf(args, name) {
  const i = args.indexOf(`--${name}`);
  return i > 0 ? args[i + 1] : undefined;
}

// Returns the parsed `add` arguments, or null when any required one is missing or not a valid value.
function parseAdd(args) {
  if (args[0] !== 'add') return null;
  const get = (name) => argOf(args, name);
  const started = get('started') ? Number(get('started')) : Date.now();
  const parsed = { repo: get('repo'), job: get('job'), kind: get('kind'), name: get('name'), status: get('status'), started };
  if (!parsed.repo || !parsed.job || !parsed.name) return null;
  if (!KINDS.includes(parsed.kind) || !STATUSES.includes(parsed.status) || !Number.isFinite(started)) return null;
  return { ...parsed, phase: get('phase'), tower: get('tower'), outputFile: get('output-file'), commit: get('commit') };
}

// The last OUTPUT_MAX characters of the redacted file, or undefined when it cannot be read: the event then has no output.
// Redacted before the cut, so a secret that straddles the cut point is still matched whole.
function tailOf(path) {
  try {
    return redact(readFileSync(path, 'utf8')).slice(-OUTPUT_MAX);
  } catch {
    return undefined;
  }
}

async function addEvent(args) {
  const a = parseAdd(args);
  if (!a) {
    console.error(USAGE);
    return;
  }
  if (!tracingOn(process.env)) return;
  const trace = await openTrace(process.env, { tower: a.tower ?? towerName(process.env, a.repo), project: projectOf(a.repo), job: a.job, phase: a.phase });
  trace.event({
    kind: a.kind,
    name: a.name,
    status: a.status,
    started: a.started,
    ended: Date.now(),
    output: a.outputFile === undefined ? undefined : tailOf(a.outputFile),
    data: a.commit === undefined ? undefined : { commit: a.commit },
  });
  trace.close();
}

// Run directly, not imported: the realpath check means a symlinked path to this file still counts as the script.
const isMain = (() => {
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
})();
if (isMain) {
  addEvent(process.argv.slice(2)).catch((e) => console.error(e.message));
}
