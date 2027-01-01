/**
 * `flow-tower record claude-code|codex|pi <session file> --tower <tower>`, `record hermes <session id> --tower <tower>`
 * and `record rows <file.json|->` (#588):
 * keeps the runs and events of a tower's agents in the trace store, where Trace and Analysis read them. Recording
 * is off unless config.json sets `"tracing": true`, because the store keeps prompts and tool results.
 * Like the other TypeScript commands, bin/flow-tower.js runs this file with Node's built-in type stripping.
 */
import { existsSync, createReadStream, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { argv, exit, stdin } from 'node:process';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { sessionJob, type RecordedJob, type RecordedRun, type Subagent } from '../core/session-job.ts';
import { readClaudeLog } from '../core/claude-log.ts';
import { readCodexLog } from '../core/codex-log.ts';
import { readPiLog } from '../core/pi-log.ts';
import { codexSubagents } from './codex-subagents.ts';
import { piSubagents } from './pi-subagents.ts';
import type { SessionLog } from '../core/session-log.ts';
import { userHome } from '../core/secrets.ts';
import { cliName } from '../../bin/cli-name.js';
import { usageOf } from '../../bin/help-table.js';
import { projectOf } from '../../tools/squad/ledger.mjs';
import { openStore } from '../../tools/squad/trace-store.mjs';
import { SOURCE, tracePath, tracingOn } from '../../tools/squad/trace.mjs';
import { fail, messageOf, towerIn, towerOf } from './tower-arg.ts';
import { readHermes } from './hermes-store.ts';

const USAGE = usageOf('record');
const ROWS_MAX_BYTES = 50 * 1024 * 1024;
const ERRORS_MAX = 10;

const text = z.string().min(1);
const whole = z.number().int();

const RunRow = z.strictObject({
  id: text,
  agent: text,
  started: whole,
  phase: z.string().optional(),
  node: z.string().optional(),
  model: z.string().optional(),
  parentId: z.string().optional(),
  ended: whole.optional(),
  outcome: z.string().optional(),
  mode: z.string().optional(),
  cost: z.number().optional(),
  promptTokens: z.number().optional(),
  cachedTokens: z.number().optional(),
  outputTokens: z.number().optional(),
});

const EventRow = z.strictObject({
  id: text,
  runId: z.string().optional(),
  kind: text,
  name: z.string().optional(),
  started: whole,
  ended: whole,
  status: z.enum(['ok', 'error']).optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  input: z.string().optional(),
  output: z.string().optional(),
}).superRefine((event, ctx) => {
  if (event.kind !== 'outcome') return;
  if (event.name === undefined) ctx.addIssue({ code: 'custom', path: ['name'], message: 'an outcome needs a name' });
  if (event.status === undefined) ctx.addIssue({ code: 'custom', path: ['status'], message: 'an outcome needs a status' });
});

const JobRow = z.strictObject({
  source: text.refine((source) => source !== SOURCE, { message: `the source "${SOURCE}" belongs to the squad` }),
  job: text,
  tower: text,
  project: z.string().nullish(),
  runs: z.array(RunRow),
  events: z.array(EventRow),
});

const RowsFile = z.strictObject({ jobs: z.array(JobRow) });

const META = z.object({ agentType: z.string().optional(), description: z.string().optional() });

interface Session {
  label: string;
  session: string;
  log: SessionLog;
  subagents: Subagent[];
  folder: string | null;
}

function fromFile(parse: (text: string) => SessionLog, subagentsIn: (file: string, name: string, log: SessionLog) => Subagent[]) {
  return async (file: string): Promise<Session> => {
    const name = basename(file, '.jsonl');
    const log = parse(readText(file));
    return { label: file, session: log.id ?? name, log, subagents: subagentsIn(file, name, log), folder: basename(dirname(file)) };
  };
}

async function hermesSession(id: string): Promise<Session> {
  const path = join(process.env.HERMES_HOME || join(homedir(), '.hermes'), 'state.db');
  if (!existsSync(path)) fail(`${path}: no Hermes database`);
  const found = await readHermes(path, id).catch((e: unknown) => fail(`${path}: ${messageOf(e)}`));
  if (!found) fail(`${path}: no session ${id}`);
  return { label: path, session: id, log: found.log, subagents: found.subagents, folder: null };
}

const PROGRAMS = {
  'claude-code': fromFile(readClaudeLog, subagentsOf),
  codex: fromFile(readCodexLog, (file, _name, log) => codexSubagents(file, log, readText)),
  pi: fromFile(readPiLog, (file) => piSubagents(file, readText)),
  hermes: hermesSession,
};

type Program = keyof typeof PROGRAMS;
type Outcome = { ok: boolean; line: string };
type SessionCommand = { kind: 'session'; program: Program; target: string; tower: string; outcome?: Outcome };
type Command = SessionCommand | { kind: 'rows'; source: string };

function isProgram(name: string | undefined): name is Program {
  return name !== undefined && Object.hasOwn(PROGRAMS, name);
}

function outcomeOf(delivered: string | undefined, failed: string | undefined): Outcome | null | undefined {
  if (delivered === undefined && failed === undefined) return undefined;
  if (delivered !== undefined && failed !== undefined) return null;
  const line = delivered ?? failed ?? '';
  return line === '' ? null : { ok: delivered !== undefined, line };
}

function commandOf(args: string[]): Command | undefined {
  let parsed;
  try {
    parsed = parseArgs({
      args,
      allowPositionals: true,
      options: { tower: { type: 'string' }, delivered: { type: 'string' }, failed: { type: 'string' } },
    });
  } catch {
    return undefined;
  }
  const [sub, ...rest] = parsed.positionals;
  const { tower, delivered, failed } = parsed.values;
  if (isProgram(sub) && rest.length === 1 && tower !== undefined) {
    const outcome = outcomeOf(delivered, failed);
    if (outcome === null) return undefined;
    return { kind: 'session', program: sub, target: rest[0], tower, outcome };
  }
  if (sub === 'rows' && rest.length === 1 && tower === undefined && delivered === undefined && failed === undefined) {
    return { kind: 'rows', source: rest[0] };
  }
  return undefined;
}

function readText(path: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch (e) {
    fail(`${path}: ${messageOf(e)}`);
  }
}

function metaOf(path: string): { type?: string; description?: string } {
  try {
    const meta = META.safeParse(JSON.parse(readFileSync(path, 'utf8')));
    return meta.success ? { type: meta.data.agentType, description: meta.data.description } : {};
  } catch {
    return {};
  }
}

function subagentsOf(file: string, session: string): Subagent[] {
  const dir = join(dirname(file), session, 'subagents');
  if (!existsSync(dir)) return [];
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch (e) {
    fail(`${dir}: ${messageOf(e)}`);
  }
  return names.filter((name) => /^agent-.+\.jsonl$/.test(name)).map((name) => {
    const id = name.slice('agent-'.length, -'.jsonl'.length);
    return { id, ...metaOf(join(dir, `agent-${id}.meta.json`)), log: readClaudeLog(readText(join(dir, name))) };
  });
}

async function saveJobs(jobs: RecordedJob[], anyProject = false): Promise<void> {
  const store = await openStore(tracePath(process.env)).catch((e: unknown) => fail(`record: ${messageOf(e)}`));
  try {
    store.replaceJobs(jobs, { anyProject });
  } catch (e) {
    store.close();
    fail(`record: nothing written: ${messageOf(e)}`);
  }
  store.close();
}

function missingFigures(runs: RecordedRun[]): string[] {
  const has = (...keys: (keyof RecordedRun)[]) => runs.some((r) => keys.some((k) => r[k] !== undefined));
  const missing: string[] = [];
  if (!has('cost')) missing.push('cost');
  if (!has('promptTokens', 'cachedTokens', 'outputTokens')) missing.push('tokens');
  return missing;
}

async function recordSession(command: SessionCommand): Promise<void> {
  const { file: towerFile, tower } = await towerIn(towerOf(command.tower));
  const found = await PROGRAMS[command.program](command.target);
  if (found.log.turns.length === 0) fail(`${found.label}: no turn in the log`);
  const project = found.log.cwd ? projectOf(found.log.cwd) : found.folder;
  const job = sessionJob({ source: command.program, session: found.session, project, tower, main: found.log, subagents: found.subagents, outcome: command.outcome });
  await saveJobs([job], true);

  const calls = job.events.filter((e) => e.kind === 'tool');
  const failed = calls.filter((e) => e.status === 'error').length;
  console.log(`recorded ${found.log.title ?? found.session}: ${job.runs.length} runs, ${calls.length} tool calls (${failed} failed), tower "${tower.name}"`);
  const noNode = [...new Set(job.runs.filter((r) => r.node === undefined).map((r) => r.agent))];
  if (noNode.length) console.log(`  no node in the tower for: ${noNode.join(', ')}`);
  const missing = missingFigures(job.runs);
  if (missing.length) console.log(`  not in the session: ${missing.join(', ')}`);
  console.log(`  open the tower, then Trace: ${cliName()} ${towerFile}`);
}

async function readRows(source: string): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of source === '-' ? stdin : createReadStream(source)) {
      size += chunk.length;
      if (size > ROWS_MAX_BYTES) fail(`${source}: larger than 50 MB`);
      chunks.push(chunk);
    }
  } catch (e) {
    fail(`${source}: ${messageOf(e)}`);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function recordRows(source: string): Promise<void> {
  const raw = await readRows(source);
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    fail(`${source}: not JSON`);
  }
  const parsed = RowsFile.safeParse(value);
  if (!parsed.success) {
    fail(parsed.error.issues.slice(0, ERRORS_MAX).map((i) => `${source}: ${i.path.join('.') || 'input'}: ${i.message}`).join('\n'));
  }
  const jobs = parsed.data.jobs.map((job) => ({ ...job, project: job.project ?? null }));
  await saveJobs(jobs);
  for (const job of jobs) console.log(`recorded ${job.job}: ${job.runs.length} runs, ${job.events.length} events, tower "${job.tower}"`);
}

const command = commandOf(argv.slice(2));
if (!command) {
  console.error(USAGE);
  exit(2);
}
if (!tracingOn(process.env)) {
  fail(`recording is off: set "tracing": true in ${join(userHome(), 'config.json')} (it keeps prompts and tool results on this machine)`);
}
if (command.kind === 'rows') await recordRows(command.source);
else await recordSession(command);
