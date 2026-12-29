import type { TraceEvent } from '../../../core/trace';
import type { TraceJobSummary } from '../../../server/trace-db';
import { median, percent, type Comparison, type UsualRow } from '../normal';
import { costOf, span } from '../stats';
import { duration, usd } from '../time';
import { countOf } from '../words';
import type { Trend } from '../trend';
import { cutCost, recordsLimits } from './tries';

export interface Bar {
  value: number;
  text: string;
  now: boolean;
  job: TraceJobSummary;
}

export interface Tile {
  name: string;
  value: string;
  line: string;
  tone?: 'good' | 'bad';
  direction?: 'up' | 'down';
  share?: number;
  bars?: Bar[];
  usual?: number;
  events: TraceEvent[];
}

export const SEVERITIES: ('high' | 'medium' | 'low')[] = ['high', 'medium', 'low'];
const FINISHED_DROP = 0.05;

function barsOf(trend: Trend | undefined): Bar[] | undefined {
  if (!trend) return undefined;
  return trend.points.map((p) => ({ value: p.value, text: trend.text(p.value), now: p.job === trend.now, job: p.job }));
}

function usualOf(trend: Trend | undefined): number | undefined {
  const earlier = trend?.points.filter((p) => p.job !== trend.now).map((p) => p.value) ?? [];
  return earlier.length > 0 ? median(earlier) : undefined;
}

function usualRow(comparison: Comparison | undefined, name: string): UsualRow | undefined {
  return comparison?.rows.find((r) => r.name === name);
}

function measureTile(name: string, value: string, trend: Trend | undefined, row: UsualRow | undefined, events: TraceEvent[]): Tile {
  const usual = row ? `usual ${row.usual}` : '';
  const tone = row?.word === 'less than usual' ? 'good' : row?.word === 'more than usual' ? 'bad' : undefined;
  const direction = row?.word === 'less than usual' ? 'down' : row?.word === 'more than usual' ? 'up' : undefined;
  return { name, value, line: usual, tone, direction, bars: barsOf(trend), usual: usualOf(trend), events };
}

function finishedTile(events: TraceEvent[], trend: Trend | undefined): Tile {
  const runs = events.filter((e) => e.run !== undefined);
  const finished = runs.filter((e) => !e.failed).length;
  const now = runs.length > 0 ? finished / runs.length : undefined;
  const usual = usualOf(trend);
  const dropped = now !== undefined && usual !== undefined && now <= usual - FINISHED_DROP;
  const direction = now === undefined || usual === undefined || now === usual ? undefined : now < usual ? 'down' : 'up';
  return {
    name: 'Runs that finished',
    value: now === undefined ? '—' : percent(now),
    line: usual === undefined ? '' : `usual ${percent(usual)}`,
    tone: dropped ? 'bad' : undefined,
    direction,
    bars: barsOf(trend),
    usual,
    events,
  };
}

function cutTile(events: TraceEvent[]): Tile {
  const cut = cutCost(events);
  return {
    name: 'Spent on answers cut short',
    value: cut.share === undefined ? '—' : percent(cut.share),
    line: cut.count === 0 ? 'none was cut' : `${cut.count} cut, ${countOf(cut.lost, 'run lost for good', 'runs lost for good')}`,
    share: cut.share,
    events: cut.runs,
  };
}

function objectionTile(events: TraceEvent[]): Tile {
  const objections = events.flatMap((e) => (e.run ? e.run.findings.map((f) => ({ finding: f, event: e })) : []));
  const fixed = objections.filter((o) => o.finding.outcome === 'fixed');
  const severities = new Set(fixed.map((o) => o.finding.severity));
  const worst = SEVERITIES.find((s) => severities.has(s));
  const line =
    fixed.length === 0
      ? 'none led to a change'
      : fixed.length === 2 && severities.size === 1
        ? `both of ${worst} severity`
        : `the most serious was ${worst}`;
  return {
    name: 'Objections fixed',
    value: `${fixed.length} of ${objections.length}`,
    line,
    share: fixed.length / objections.length,
    events: [...new Set(fixed.map((o) => o.event))],
  };
}

/** The top-of-page tiles of a job: cost, duration, finished runs against the earlier jobs, then the spend on cut answers and the fixed objections when recorded. */
export function tiles(events: TraceEvent[], trend: Trend[] | undefined, comparison: Comparison | undefined): Tile[] {
  const figure = (name: string) => trend?.find((t) => t.name === name);
  const costs = costOf(events).known;
  const result: Tile[] = [
    measureTile('Cost', costs === undefined ? '—' : usd(costs), figure('Cost'), usualRow(comparison, 'Cost'), events),
    measureTile('Duration', duration(span(events)), figure('Start to end'), usualRow(comparison, 'Start to end'), events),
    finishedTile(events, figure('Runs that finished')),
  ];
  if (recordsLimits(events)) result.push(cutTile(events));
  if (events.some((e) => e.run?.findings.length)) result.push(objectionTile(events));
  return result;
}
