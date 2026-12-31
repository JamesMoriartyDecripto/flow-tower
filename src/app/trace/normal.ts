import type { TraceJobKey, TraceJobSummary } from '../../server/trace-db';
import { belongs } from './scope.ts';
import { duration, usd } from './time.ts';
import { countOf } from './words.ts';

export const MIN_EARLIER = 3;
export const LOW_RATIO = 0.67;
export const HIGH_RATIO = 1.5;

export type UsualWord = 'as usual' | 'less than usual' | 'more than usual';

export interface UsualRow {
  name: string;
  now: string;
  usual: string;
  ratio: number | undefined;
  word: UsualWord;
}

export interface Comparison {
  earlier: number;
  rows: UsualRow[];
}

interface Figure {
  name: string;
  value: (job: TraceJobSummary) => number | null;
  text: (value: number) => string;
}

const FIGURES: Figure[] = [
  { name: 'Start to end', value: (j) => (j.end === null ? null : j.end - j.start), text: duration },
  { name: 'Cost', value: (j) => j.cost, text: (v) => usd(v) },
  { name: 'Runs', value: (j) => j.runs, text: (v) => countOf(v, 'run', 'runs') },
  { name: 'Runs that did not finish', value: (j) => (j.runs > 0 ? j.failed / j.runs : null), text: percent },
];

export function percent(v: number): string {
  return `${Math.round(v * 100)}%`;
}

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function judge(now: number, usual: number): { ratio: number | undefined; word: UsualWord } {
  if (usual === 0) return { ratio: undefined, word: now === 0 ? 'as usual' : 'more than usual' };
  const ratio = now / usual;
  const word = ratio < LOW_RATIO ? 'less than usual' : ratio > HIGH_RATIO ? 'more than usual' : 'as usual';
  return { ratio, word };
}

/** The jobs of `job`'s tower and source that ran and ended, in the order given. */
export function sameTower(job: TraceJobSummary, jobs: TraceJobSummary[]): TraceJobSummary[] {
  return jobs.filter(
    (j) =>
      j.source === job.source &&
      j.runs > 0 &&
      j.end !== null &&
      job.tower !== null &&
      belongs({ names: [job.tower] }, j.tower),
  );
}

/** How `job` compares with the earlier jobs of its tower and source: one row per figure with enough known values. */
export function compare(job: TraceJobSummary, jobs: TraceJobSummary[]): Comparison {
  const earlier = sameTower(job, jobs).filter((j) => j.start < job.start);
  if (earlier.length < MIN_EARLIER) return { earlier: earlier.length, rows: [] };
  const rows = FIGURES.flatMap((figure): UsualRow[] => {
    const now = figure.value(job);
    const known = earlier.map((j) => figure.value(j)).filter((v): v is number => v !== null);
    if (now === null || known.length < MIN_EARLIER) return [];
    const usual = median(known);
    return [{ name: figure.name, now: figure.text(now), usual: figure.text(usual), ...judge(now, usual) }];
  });
  return { earlier: earlier.length, rows };
}

/** The listed summary of the job `job` names, or undefined when none is listed (a file opened on its own). */
export function summaryOf(job: TraceJobKey, jobs: TraceJobSummary[]): TraceJobSummary | undefined {
  return jobs.find(
    (j) => j.source === job.source && (j.project ?? null) === (job.project ?? null) && (j.job ?? null) === (job.job ?? null),
  );
}

/** How `job` compares with its tower, or undefined when `job` is not one of the listed jobs. */
export function comparisonOf(job: TraceJobKey, jobs: TraceJobSummary[]): Comparison | undefined {
  const summary = summaryOf(job, jobs);
  return summary && compare(summary, jobs);
}
