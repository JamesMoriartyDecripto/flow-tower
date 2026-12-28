import type { TraceJobSummary } from '../../server/trace-db';
import { percent, sameTower } from './normal';
import { duration, usd } from './time';

const WINDOW = 20;
const MIN_JOBS = 4;

export interface TrendPoint {
  job: TraceJobSummary;
  value: number;
}

export interface Trend {
  name: string;
  text: (value: number) => string;
  /** The job the trend is about. */
  now: TraceJobSummary;
  /** How many jobs the trend covers, this one included. */
  jobs: number;
  /** The jobs whose value is known, in order of start. */
  points: TrendPoint[];
}

const FIGURES: { name: string; value: (j: TraceJobSummary) => number | null; text: (v: number) => string }[] = [
  { name: 'Cost', value: (j) => j.cost, text: usd },
  { name: 'Start to end', value: (j) => (j.end === null ? null : j.end - j.start), text: duration },
  { name: 'Runs that finished', value: (j) => (j.runs > 0 ? (j.runs - j.failed) / j.runs : null), text: percent },
];

function sameJob(a: TraceJobSummary, b: TraceJobSummary): boolean {
  return a.source === b.source && a.project === b.project && a.job === b.job && a.start === b.start;
}

/** The last 20 jobs of `job`'s tower and source, `job` among them, with each figure's known values; undefined under 4 jobs. */
export function trend(job: TraceJobSummary, jobs: TraceJobSummary[]): Trend[] | undefined {
  const others = sameTower(job, jobs).filter((j) => !sameJob(j, job));
  const all = [...others, job].sort((a, b) => a.start - b.start);
  const recent = all.slice(-WINDOW);
  const shown = recent.includes(job) ? recent : [...all.slice(-(WINDOW - 1)), job].sort((a, b) => a.start - b.start);
  if (shown.length < MIN_JOBS) return undefined;
  return FIGURES.map((figure) => ({
    name: figure.name,
    text: figure.text,
    now: job,
    jobs: shown.length,
    points: shown.flatMap((j): TrendPoint[] => {
      const value = figure.value(j);
      return value === null ? [] : [{ job: j, value }];
    }),
  }));
}
