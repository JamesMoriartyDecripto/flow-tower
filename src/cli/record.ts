/**
 * `flow-tower record claude-code <session.jsonl> --tower <tower>` and `flow-tower record rows <file.json|->` (#588):
 * keeps the runs and events of a tower's agents in the trace store, where Trace and Analysis read them. Recording
 * is off unless config.json sets `"tracing": true`, because the store keeps prompts and tool results.
 * Like the other TypeScript commands, bin/flow-tower.js runs this file with Node's built-in type stripping.
 */
import { existsSync, createReadStream, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { argv, exit, stdin } from 'node:process';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { claudeJob, type ClaudeSubagent, type RecordedJob } from '../core/claude-job.ts';
import { readClaudeLog, type ClaudeLog } from '../core/claude-log.ts';
import { loadLibrary } from '../core/loader.ts';
import { userHome } from '../core/secrets.ts';
import type { ResolvedTower } from '../core/types.ts';
import { cliName } from '../../bin/cli-name.js';
import { usageOf } from '../../bin/help-table.js';
import { towerMatches } from '../../bin/tower-resolver.js';
import { projectOf } from '../../tools/squad/ledger.mjs';
import { openStore } from '../../tools/squad/trace-store.mjs';
import { SOURCE, tracePath, tracingOn } from '../../tools/squad/trace.mjs';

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

type Command = { kind: 'claude-code'; file: string; tower: string; outcome?: { ok: boolean; line: string } } | { kind: 'rows'; source: string };

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

function fail(message: string): never {
  console.error(message);
  exit(1);
}

function outcomeOf(delivered: string | undefined, failed: string | undefined): { ok: boolean; line: string } | null | undefined {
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
  if (sub === 'claude-code' && rest.length === 1 && tower !== undefined) {
    const outcome = outcomeOf(delivered, failed);
    if (outcome === null) return undefined;
    return { kind: 'claude-code', file: rest[0], tower, outcome };
  }
  if (sub === 'rows' && rest.length === 1 && tower === undefined && delivered === undefined && failed === undefined) {
    return { kind: 'rows', source: rest[0] };
  }
  return undefined;
}

function towerOf(arg: string): string {
  const matches = towerMatches(arg);
  if (matches.length === 1) return matches[0];
  if (matches.length === 0) fail(`no tower at or named "${arg}": pass a path, or a name from flow-tower library list`);
  fail(`"${arg}" matches several towers: ${matches.join(', ')}: pass a path`);
}

function towerFileIn(folder: string): string {
  const names = readdirSync(folder).filter((name) => name.endsWith('.tower.yaml')).sort();
  if (names.length === 0) fail(`${folder}: no tower file in this folder`);
  if (names.length > 1) fail(`${folder} holds several towers: ${names.join(', ')}: pass one of them`);
  return join(folder, names[0]);
}

async function towerIn(path: string): Promise<{ file: string; tower: ResolvedTower }> {
  let isDirectory: boolean;
  try {
    isDirectory = statSync(path).isDirectory();
  } catch (e) {
    fail(`${path}: ${messageOf(e)}`);
  }
  const file = isDirectory ? towerFileIn(path) : path;
  const { workspace, files } = await loadLibrary([file]);
  const id = [...files].find(([, p]) => p === file)?.[0];
  const tower = id === undefined ? undefined : workspace.towers[id];
  if (!tower) fail(`${file} is not a tower file`);
  const broken = tower.issues.find((i) => i.level === 'error');
  if (broken) fail(`${file}: ${broken.message}; run flow-tower validate`);
  return { file, tower };
}

function readLog(path: string): ClaudeLog {
  let raw: string;
  try {
    raw = readFileSync(path, 'utf8');
  } catch (e) {
    fail(`${path}: ${messageOf(e)}`);
  }
  return readClaudeLog(raw);
}

function metaOf(path: string): { type?: string; description?: string } {
  try {
    const meta = META.safeParse(JSON.parse(readFileSync(path, 'utf8')));
    return meta.success ? { type: meta.data.agentType, description: meta.data.description } : {};
  } catch {
    return {};
  }
}

function subagentsOf(file: string, session: string): ClaudeSubagent[] {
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
    return { id, ...metaOf(join(dir, `agent-${id}.meta.json`)), log: readLog(join(dir, name)) };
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

async function recordClaude(file: string, towerArg: string, outcome: { ok: boolean; line: string } | undefined): Promise<void> {
  const { file: towerFile, tower } = await towerIn(towerOf(towerArg));
  const session = basename(file, '.jsonl');
  const main = readLog(file);
  if (main.turns.length === 0) fail(`${file}: no turn in the log`);
  const subagents = subagentsOf(file, session);
  const project = main.cwd ? projectOf(main.cwd) : basename(dirname(file));
  const job = claudeJob({ session, project, tower, main, subagents, outcome });
  await saveJobs([job], true);

  const calls = job.events.filter((e) => e.kind === 'tool');
  const failed = calls.filter((e) => e.status === 'error').length;
  console.log(`recorded ${main.title ?? session}: ${job.runs.length} runs, ${calls.length} tool calls (${failed} failed), tower "${tower.name}"`);
  const noNode = [...new Set(job.runs.filter((r) => r.node === undefined).map((r) => r.agent))];
  if (noNode.length) console.log(`  no node in the tower for: ${noNode.join(', ')}`);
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
else await recordClaude(command.file, command.tower, command.outcome);
