import type { TraceEvent, TraceRun, TraceStep } from '../../core/trace';
import { trackOf } from './view';

export interface FeedLine {
  id: string;
  at: number;
  tone: 'run' | 'done' | 'error' | 'info';
  who: string;
  what: string;
  full: string;
  event: string;
  step?: number;
  count: number;
}

export type FeedFilter = 'all' | 'calls' | 'errors';

/** The last two parts of a path such as `src/app/trace/Lanes.tsx`; any other target is shown as it is. */
export function shortTarget(target: string): string {
  if (!target.includes('/') || target.includes(' ')) return target;
  return target.split('/').slice(-2).join('/');
}

function lineOf(event: TraceEvent, part: string, at: number, tone: FeedLine['tone'], what: string, step?: number, full = what): FeedLine {
  return { id: `${event.id}:${part}`, at, tone, who: trackOf(event), what, full, event: event.id, step, count: 1 };
}

function stepLines(event: TraceEvent, run: TraceRun): FeedLine[] {
  if (run.rebuilt) return [];
  return run.steps.flatMap((step: TraceStep, index) => {
    if (step.kind === 'call' && !step.failed) return [];
    const full = step.target ? `${step.name} ${step.target}` : step.name;
    const what = step.target ? `${step.name} ${shortTarget(step.target)}` : step.name;
    const tone = step.failed ? 'error' : 'done';
    return [lineOf(event, `step${index}`, step.end, tone, what, index, full)];
  });
}

function eventLines(event: TraceEvent): FeedLine[] {
  const run = event.run;
  if (!run) return [lineOf(event, 'end', event.end, event.failed ? 'error' : 'info', event.title)];
  const outcome = event.failed ? (run.outcome ?? event.title) : event.title;
  const what = run.rebuilt ? `${outcome} · ${run.calls} calls, without their times` : outcome;
  return [
    lineOf(event, 'start', event.start, 'run', event.title),
    ...stepLines(event, run),
    lineOf(event, 'end', event.end, event.failed ? 'error' : 'done', what),
  ];
}

function byOrder(a: FeedLine, b: FeedLine): number {
  if (a.at !== b.at) return a.at - b.at;
  if (a.event !== b.event) return a.event < b.event ? -1 : 1;
  return (a.step ?? -1) - (b.step ?? -1);
}

/** The lines of the events, in time order. */
export function feedLines(events: TraceEvent[]): FeedLine[] {
  return events.flatMap(eventLines).sort(byOrder);
}

/** How many lines start at or before t. */
export function linesUpTo(lines: FeedLine[], t: number): number {
  let lo = 0;
  let hi = lines.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].at <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** How many error lines start at or before t. */
export function errorsUpTo(lines: FeedLine[], t: number): number {
  return lines.slice(0, linesUpTo(lines, t)).filter((line) => line.tone === 'error').length;
}

/** The first error line with after < at <= to, if any. */
export function nextError(lines: FeedLine[], after: number, to: number): FeedLine | undefined {
  for (let i = linesUpTo(lines, after); i < lines.length && lines[i].at <= to; i++) {
    if (lines[i].tone === 'error') return lines[i];
  }
  return undefined;
}

function keeps(line: FeedLine, filter: FeedFilter): boolean {
  if (filter === 'all') return true;
  return filter === 'calls' ? line.step !== undefined : line.tone === 'error';
}

/** The newest lines up to t, newest first; repeats of the same event, text and tone fold into one with a count. */
export function feedAt(lines: FeedLine[], t: number, filter: FeedFilter, limit = 150): FeedLine[] {
  const out: FeedLine[] = [];
  for (let i = linesUpTo(lines, t) - 1; i >= 0 && out.length < limit; i--) {
    const line = lines[i];
    if (!keeps(line, filter)) continue;
    const last = out.at(-1);
    if (last && last.event === line.event && last.full === line.full && last.tone === line.tone) last.count += line.count;
    else out.push({ ...line });
  }
  return out;
}
