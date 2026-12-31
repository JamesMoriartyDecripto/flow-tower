/**
 * `flow-tower analysis <tower> [--since <date>] [--last <n>] [--json]` (#588): the figures of the recorded jobs of a
 * tower, read from the trace store, so a person or an agent reads them without the browser. It writes nothing and
 * works with recording off.
 */
import { existsSync } from 'node:fs';
import { argv, exit } from 'node:process';
import { parseArgs } from 'node:util';
import { usageOf } from '../../bin/help-table.js';
import { tracePath } from '../../tools/squad/trace.mjs';
import { percent } from '../app/trace/normal.ts';
import { belongs } from '../app/trace/scope.ts';
import {
  beforeAfter,
  towerFigures,
  type AdviceFigure,
  type BeforeAfter,
  type FigureRow,
  type NodeCompare,
  type NodeFigure,
  type NodeSide,
  type TowerFigures,
} from '../app/trace/towerFigures.ts';
import { clock, duration, usd } from '../app/trace/time.ts';
import { countOf } from '../app/trace/words.ts';
import { count } from '../core/numbers.ts';
import type { TraceJob } from '../core/trace.ts';
import { buildJob } from '../core/trace-job.ts';
import { stagesOf } from '../core/trace-stage.ts';
import type { ResolvedTower } from '../core/types.ts';
import { openTraces, type TraceJobSummary, type TraceReader } from '../server/trace-db.ts';
import { fail, messageOf, towerIn, towerOf } from './tower-arg.ts';

const USAGE = usageOf('analysis');
const LAST_DEFAULT = 20;
const LAST_MAX = 500;
const FEW_JOBS = 3;
const DATE_START = /^\d{4}-\d{2}-\d{2}/;
const UNREADABLE = 'the recorded jobs cannot be read: they need Node 22.13 or later, and a store of this version (recording once updates it)';

const READ: Record<string, (value: number) => string> = {
  'Start to end': duration,
  Cost: usd,
  Runs: count,
  Finished: percent,
};

interface SourceBlock {
  source: string;
  read: number;
  older: number;
  figures: TowerFigures;
  comparison?: BeforeAfter;
}

function refuse(message: string): never {
  console.error(message);
  exit(2);
}

function parsedOf(args: string[]) {
  try {
    return parseArgs({
      args,
      allowPositionals: true,
      options: { since: { type: 'string' }, last: { type: 'string' }, json: { type: 'boolean', default: false } },
    });
  } catch {
    return refuse(USAGE);
  }
}

function lastOf(text: string | undefined): number {
  if (text === undefined) return LAST_DEFAULT;
  const n = Number(text);
  if (!/^\d+$/.test(text) || n < 1 || n > LAST_MAX) refuse(`--last takes a whole number from 1 to ${LAST_MAX}`);
  return n;
}

function localMidnightOfDate(text: string): number {
  const [y, m, d] = text.split('-').map(Number);
  const at = new Date(y, m - 1, d);
  return at.getMonth() === m - 1 && at.getDate() === d ? at.getTime() : NaN;
}

function sinceOf(text: string | undefined): number | undefined {
  if (text === undefined) return undefined;
  const day = localMidnightOfDate(text.slice(0, 10));
  const at = !DATE_START.test(text) || Number.isNaN(day) ? NaN : text.length === 10 ? day : Date.parse(text);
  if (Number.isNaN(at)) refuse(`--since takes a date such as 2026-12-18 or 2026-12-18T15:30, not "${text}"`);
  return at;
}

function jobsBySource(summaries: TraceJobSummary[], tower: string): [string, TraceJobSummary[]][] {
  const bySource = new Map<string, TraceJobSummary[]>();
  for (const s of summaries) {
    if (s.runs === 0 || !belongs({ names: [tower] }, s.tower)) continue;
    const list = bySource.get(s.source) ?? [];
    list.push(s);
    bySource.set(s.source, list);
  }
  return [...bySource];
}

function jobOf(reader: TraceReader, s: TraceJobSummary, stageOf: ReturnType<typeof stagesOf>): TraceJob {
  const key = { source: s.source, project: s.project, job: s.job };
  const { runs, events } = reader.rows(key);
  return buildJob(key, runs, events, stageOf);
}

async function blocksOf(tower: ResolvedTower, last: number, sinceAt: number | undefined): Promise<SourceBlock[]> {
  const path = tracePath(process.env);
  const reader = await openTraces(path);
  if (!reader) return existsSync(path) ? fail(UNREADABLE) : [];
  try {
    const stageOf = stagesOf([tower]);
    return jobsBySource(reader.jobs(Infinity), tower.name)
      .map(([source, all]) => {
        const list = all.slice(0, last);
        const jobs = list.map((s) => jobOf(reader, s, stageOf));
        return {
          source,
          read: list.length,
          older: all.length - list.length,
          figures: towerFigures(jobs),
          comparison: sinceAt === undefined ? undefined : beforeAfter(jobs, sinceAt),
        };
      })
      .sort((a, b) => b.read - a.read);
  } finally {
    reader.close();
  }
}

const shown = (value: number | undefined, read: (v: number) => string): string => (value === undefined ? 'unknown' : read(value));

const nameOf = (x: { node?: string; agent: string }) => x.node ?? x.agent;

function section(heading: string, items: string[]): string[] {
  return items.length === 0 ? [`  ${heading}: none`] : [`  ${heading}:`, ...items.map((item) => `    ${item}`)];
}

function datesOf(f: TowerFigures): string {
  return f.from === undefined || f.to === undefined ? 'no dates recorded' : `from ${clock(f.from)} to ${clock(f.to, f.from)}`;
}

function usualText(u: TowerFigures['usual']): string {
  const values: [string, number | undefined][] = [
    ['Start to end', u.durationMs],
    ['Cost', u.cost],
    ['Runs', u.runs],
    ['Finished', u.finished],
  ];
  return `  Usual: ${values.map(([name, v]) => `${name} ${shown(v, READ[name])}`).join(' · ')}`;
}

function objectionsText(n: NodeFigure): string {
  if (n.raised === 0) return '';
  const undecided = n.undecided > 0 ? `, ${n.undecided} undecided` : '';
  return `, objections: ${n.kept} kept, ${n.dropped} dropped${undecided}`;
}

function nodeText(n: NodeFigure): string {
  const cost = n.cost === undefined ? 'not recorded' : `${usd(n.cost)}${n.costUnknown > 0 ? '+' : ''}`;
  const calls = n.tools > 0 ? `, ${n.failedTools} of ${n.tools} calls failed` : '';
  return `${nameOf(n)}: in ${countOf(n.jobs, 'job', 'jobs')}, ${countOf(n.runs, 'run', 'runs')}, ${n.finished} finished, cost ${cost}, median ${duration(n.medianMs)}${calls}${objectionsText(n)}`;
}

function adviceLine(a: AdviceFigure): string {
  return `${nameOf(a)}: look at ${a.look}`;
}

function sideText(side: NodeSide | undefined): string {
  if (side === undefined) return 'not run';
  const cost = side.medianCost === undefined ? [] : [`median cost ${usd(side.medianCost)}`];
  return [countOf(side.runs, 'run', 'runs'), `${percent(side.finished)} finished`, ...cost, `median ${duration(side.medianMs)}`].join(', ');
}

function nodeChangeText(n: NodeCompare): string {
  return `${nameOf(n)}: before ${sideText(n.before)}; after ${sideText(n.after)}`;
}

function figureText(row: FigureRow): string {
  const read = READ[row.name];
  return `${row.name}: before ${shown(row.before, read)}, after ${shown(row.after, read)}, ${row.word ?? 'too few jobs to compare'}`;
}

function sameSide(a: NodeSide | undefined, b: NodeSide | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  return a.finished === b.finished && a.medianCost === b.medianCost && a.medianMs === b.medianMs && a.failedShare === b.failedShare;
}

function comparisonText(c: BeforeAfter, since: number): string[] {
  const changed = c.nodes.filter((n) => !sameSide(n.before, n.after));
  const unsure = c.advice.unsure.length > 0 ? section('Advice with too few jobs to compare', c.advice.unsure.map(adviceLine)) : [];
  const across = c.across > 0 ? `, ${c.across} across it` : '';
  return [
    `  Since ${clock(since)}: ${countOf(c.before.jobs, 'job', 'jobs')} before, ${countOf(c.after.jobs, 'job', 'jobs')} after${across}`,
    ...section('Figures', c.rows.map(figureText)),
    ...section('Nodes that changed', changed.map(nodeChangeText)),
    ...section('Advice gone', c.advice.gone.map(adviceLine)),
    ...section('Advice new', c.advice.new.map(adviceLine)),
    ...section('Advice still', c.advice.still.map(adviceLine)),
    ...unsure,
  ];
}

function sourceText({ source, figures: f, comparison, older }: SourceBlock, sinceAt: number | undefined): string[] {
  const left = older > 0 ? [`  ${countOf(older, 'older job', 'older jobs')} not read: --last takes up to ${LAST_MAX}`] : [];
  return [
    source,
    `  ${countOf(f.jobs, 'job', 'jobs')}, ${datesOf(f)}`,
    ...left,
    `  Endings: ${Object.entries(f.endings).map(([answer, n]) => `${answer} ${n}`).join(' · ')}`,
    usualText(f.usual),
    ...section('Nodes', f.nodes.map(nodeText)),
    ...section('Advice', f.advice.map((a) => `${adviceLine(a)}, in ${a.jobs} of ${f.jobs} jobs`)),
    ...(comparison && sinceAt !== undefined ? comparisonText(comparison, sinceAt) : []),
  ];
}

function textOf(blocks: SourceBlock[], sinceAt: number | undefined): string {
  const parts = blocks.map((block) => sourceText(block, sinceAt).join('\n'));
  if (blocks.some((b) => b.figures.jobs < FEW_JOBS)) parts.push('Few jobs: these are examples, not a trend.');
  return parts.join('\n\n');
}

const parsed = parsedOf(argv.slice(2));
const [tower, ...extra] = parsed.positionals;
if (tower === undefined || extra.length > 0) refuse(USAGE);
const sinceAt = sinceOf(parsed.values.since);
const lastCount = lastOf(parsed.values.last);
const { tower: resolved } = await towerIn(towerOf(tower));
const blocks = await blocksOf(resolved, lastCount, sinceAt).catch((e: unknown) => fail(`analysis: ${messageOf(e)}`));
if (blocks.length === 0) fail(`no recorded job names the tower "${resolved.name}": see flow-tower record`);
console.log(parsed.values.json ? JSON.stringify({ tower: resolved.name, sources: blocks }, null, 2) : textOf(blocks, sinceAt));
