import { z } from 'zod';
import { redact } from './redact.js';
import type { TraceEvent, TraceJob, TraceRun } from './trace.js';

const MAGIC = [0x46, 0x54, 0x57, 0x52];
const VERSION = 2;
const LIMIT = { file: 40e6, inflated: 100e6, events: 5000, parts: 50000 };
const FIRST_TIME = 883612800000; // 1998-01-01 UTC, in ms
const LAST_TIME = 4102444800000; // 2100-01-01 UTC, in ms

export const MESSAGE = {
  notTimeline: 'This is not a timeline file.',
  newer: 'This file was made by a newer version. Update Flow Tower to open it.',
  trial: 'This file was made by an old trial version (version 1) and cannot be opened.',
  large: 'The timeline is too large to open.',
  damaged: 'The file is damaged or incomplete.',
  invalid: 'The file is not a valid timeline',
};

/** A problem a person can read; any other error while reading means the file is damaged. */
class Refused extends Error {}

const when = z.number().min(FIRST_TIME).max(LAST_TIME);
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const textRef = z.object({ hash, size: z.number().min(0).optional() });
const web = z.url({ protocol: /^https?$/ });

/** The count is checked before the items, so a file with too many is refused without validating each one. */
const listOf = <T extends z.ZodType>(item: T, max: number) => z.array(z.unknown()).max(max).pipe(z.array(item));

const finding = z.object({
  id: z.string(),
  severity: z.enum(['high', 'medium', 'low']),
  file: z.string().optional(),
  what: z.string(),
  why: z.string().optional(),
  fix: z.string().optional(),
  outcome: z.enum(['fixed', 'dropped', 'postponed']).optional(),
  reason: z.string().optional(),
  commit: z.string().optional(),
});

const step = z.object({
  kind: z.enum(['call', 'tool']),
  name: z.string(),
  target: z.string().optional(),
  failed: z.boolean(),
  start: when,
  end: when,
  tone: z.enum(['read', 'edit', 'check']),
  cost: z.number().optional(),
  cut: z.boolean(),
  input: textRef.optional(),
  output: textRef.optional(),
  inputTokens: z.number().optional(),
  cachedTokens: z.number().optional(),
  outputTokens: z.number().optional(),
  limited: z.boolean().optional(),
});

const run = z.object({
  agent: z.string(),
  model: z.string().optional(),
  node: z.string().optional(),
  outcome: z.string().optional(),
  cost: z.number().optional(),
  inputTokens: z.number().optional(),
  cachedTokens: z.number().optional(),
  outputTokens: z.number().optional(),
  calls: z.number().int().min(0),
  rebuilt: z.boolean(),
  askedBy: z.literal('person').optional(),
  inputs: listOf(z.object({ name: z.string(), text: textRef }), LIMIT.parts),
  steps: listOf(step, LIMIT.parts),
  files: listOf(z.string(), LIMIT.parts),
  verdict: z.enum(['approve', 'changes']).optional(),
  findings: listOf(finding, LIMIT.parts),
  report: textRef.optional(),
});

const event = z
  .object({
    id: z.string(),
    phase: z.number(),
    who: z.enum(['person', 'script', 'model']),
    kind: z.string(),
    title: z.string(),
    start: when,
    end: when,
    failed: z.boolean(),
    step: z.string().optional(),
    commit: z.string().optional(),
    text: textRef.optional(),
    note: z.string().optional(),
    url: web.optional(),
    run: run.optional(),
  })
  .refine((e) => e.end >= e.start, { error: 'an event ends before it starts' });

const phase = z.object({
  name: z.string(),
  kind: z.enum(['plan', 'work', 'review']),
  events: listOf(event, LIMIT.events).check(z.minLength(1)),
});

const TOWER_MAX = 200;

const job = z.object({
  id: z.string(),
  source: z.string(),
  project: z.string().optional(),
  job: z.string().optional(),
  title: z.string().optional(),
  tower: z.string().max(TOWER_MAX).optional(),
  phases: listOf(phase, LIMIT.events).check(z.minLength(1)),
});

const content = z.object({
  made: when,
  from: z.string().max(80),
  full: z.boolean(),
  job,
  texts: z.record(hash, z.string()),
});

/** A list over its count is "too large"; any other failure names the first path that is not valid. */
function refuse(error: z.ZodError): never {
  if (error.issues.some((i) => i.code === 'too_big' && i.origin === 'array')) throw new Refused(MESSAGE.large);
  throw new Refused(`${MESSAGE.invalid} (${error.issues[0].path.join('.')}).`);
}

/** Keeps the texts that an event refers to: every object with a `hash` field is a reference. */
function referencedHashes(value: unknown, found = new Set<string>()): Set<string> {
  JSON.stringify(value, (_key, v: unknown) => {
    if (typeof v === 'object' && v !== null && 'hash' in v && typeof v.hash === 'string') found.add(v.hash);
    return v;
  });
  return found;
}

function shortRun(r: TraceRun): TraceRun {
  return { ...r, inputs: [], steps: r.steps.map(({ input, output, ...s }) => s) };
}

/** Without the texts: prompts, what the tools read or returned, and the output of a check; reports, times and costs stay. */
function shortEvent(e: TraceEvent): TraceEvent {
  const { text, run: r, ...rest } = e;
  return { ...rest, ...(r && { run: shortRun(r) }) };
}

function shortJob(j: TraceJob): TraceJob {
  return { ...j, phases: j.phases.map((p) => ({ ...p, events: p.events.map(shortEvent) })) };
}

function shapedJob(j: TraceJob, full: boolean) {
  const tower = typeof j.tower === 'string' ? j.tower.slice(0, TOWER_MAX) : j.tower;
  const parsed = job.safeParse({ ...(full ? j : shortJob(j)), tower });
  if (!parsed.success) refuse(parsed.error);
  return parsed.data;
}

/** The hashes of the texts a file of this job holds: a short file holds no prompts. */
export function textHashes(j: TraceJob, full: boolean): string[] {
  return [...referencedHashes(shapedJob(j, full))];
}

/** The file limit: true when a file of this many bytes cannot be opened. */
export function tooLarge(size: number): boolean {
  return size > LIMIT.file;
}

function overCounts(j: TraceJob): boolean {
  const events = j.phases.flatMap((p) => p.events);
  return events.length > LIMIT.events || parts(events) > LIMIT.parts;
}

/** Job, and the texts it refers to, to the bytes of a file. Every text is redacted; fields the file does not list are left out. */
export async function packJob(
  j: TraceJob,
  { texts, full, from, made }: { texts: Record<string, string>; full: boolean; from: string; made: number },
): Promise<Uint8Array> {
  const shaped = shapedJob(j, full);
  const refs = referencedHashes(shaped);
  const kept = Object.fromEntries([...refs].filter((h) => Object.hasOwn(texts, h)).map((h) => [h, texts[h]]));
  const redacted = JSON.parse(
    JSON.stringify({ made, from, full, job: shaped, texts: kept }, (_key, v: unknown) => (typeof v === 'string' ? redact(v) : v)),
  );
  const parsed = content.safeParse(redacted);
  if (!parsed.success) refuse(parsed.error);
  const checked = parsed.data;
  const json = JSON.stringify(checked);
  if (new Blob([json]).size > LIMIT.inflated || overCounts(checked.job)) throw new Refused(MESSAGE.large);
  const body = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array([...MAGIC, VERSION, ...new Uint8Array(await new Response(body).arrayBuffer())]);
  if (tooLarge(bytes.length)) throw new Refused(MESSAGE.large);
  return bytes;
}

/** Stops as soon as the content grows past the limit: a small file can unpack to one that fills the memory. */
async function inflate(bytes: Uint8Array): Promise<string> {
  const reader = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const parts: BlobPart[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > LIMIT.inflated) {
      await reader.cancel();
      throw new Refused(MESSAGE.large);
    }
    parts.push(value);
  }
  return new Blob(parts).text();
}

function parts(events: TraceEvent[]): number {
  return events.reduce((n, e) => {
    const r = e.run;
    return n + (r ? r.steps.length + r.findings.length + r.files.length + r.inputs.length : 0);
  }, 0);
}

/** Each event names the index of the phase that holds it. */
function withPhaseIndex(j: TraceJob): TraceJob {
  return { ...j, phases: j.phases.map((p, index) => ({ ...p, events: p.events.map((e) => ({ ...e, phase: index })) })) };
}

/** Bytes of a file to { made, from, full, job, texts }. Throws an Error whose message can be shown. */
export async function unpackJob(bytes: Uint8Array) {
  if (tooLarge(bytes.length)) throw new Refused(MESSAGE.large);
  if (bytes.length < 5 || MAGIC.some((b, i) => bytes[i] !== b)) throw new Refused(MESSAGE.notTimeline);
  const version = bytes[4];
  if (version === 1) throw new Refused(MESSAGE.trial);
  if (version > VERSION) throw new Refused(MESSAGE.newer);
  if (version !== VERSION) throw new Refused(MESSAGE.notTimeline);

  let raw: unknown;
  try {
    raw = JSON.parse(await inflate(bytes.subarray(5)));
  } catch (e) {
    if (e instanceof Refused) throw e;
    throw new Refused(MESSAGE.damaged);
  }

  const read = content.safeParse(raw);
  if (!read.success) refuse(read.error);
  const job = withPhaseIndex(read.data.job);
  const events = job.phases.flatMap((p) => p.events);
  if (overCounts(job)) throw new Refused(MESSAGE.large);
  if (new Set(events.map((e) => e.id)).size !== events.length) throw new Refused(`${MESSAGE.invalid} (event ids).`);
  return { ...read.data, job };
}
