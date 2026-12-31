import type { TraceEvent, TraceJob, TraceRun } from '../../core/trace';
import { duration } from './time.ts';

export interface Outcomes {
  fixed: number;
  dropped: number;
  postponed: number;
  unknown: number;
}

export type RunEvent = TraceEvent & { run: TraceRun };
type Timed = Pick<TraceEvent, 'start' | 'end'>;
type Fate = 'none' | 'first' | 'recovered' | 'failing';

export function withRun(events: TraceEvent[]): RunEvent[] {
  return events.filter((e): e is RunEvent => e.run !== undefined);
}

function reviewsOf(events: TraceEvent[]): RunEvent[] {
  return withRun(events).filter((e) => e.run.verdict !== undefined);
}

export interface Cost {
  known: number | undefined;
  unknown: number;
}

/** The sum of the recorded run costs and the count of runs without one; `known` is undefined when no run records a cost. */
export function costOf(events: TraceEvent[]): Cost {
  const runs = withRun(events);
  const costs = runs.flatMap((e) => e.run.cost ?? []);
  const total = costs.reduce((sum, c) => sum + c, 0);
  return { known: costs.length === 0 && runs.length > 0 ? undefined : total, unknown: runs.length - costs.length };
}

/** Time covered by at least one of the events: runs in parallel count once. */
export function busy(events: Timed[]): number {
  let total = 0;
  let end = -Infinity;
  for (const e of [...events].sort((a, b) => a.start - b.start)) {
    total += Math.max(0, e.end - Math.max(end, e.start));
    end = Math.max(end, e.end);
  }
  return total;
}

/** From the first start to the last end, or undefined for no event. */
export function bounds(events: Timed[]): { start: number; end: number } | undefined {
  if (events.length === 0) return undefined;
  let start = events[0].start;
  let end = events[0].end;
  for (const e of events) {
    if (e.start < start) start = e.start;
    if (e.end > end) end = e.end;
  }
  return { start, end };
}

/** From the first start to the last end; 0 for no event. */
export function span(events: Timed[]): number {
  const at = bounds(events);
  return at ? at.end - at.start : 0;
}

/** The checks of a run in order: passed at once, passed after a failure, or still failing at the end. */
export function checkFate(run: TraceRun): Fate {
  const checks = run.steps.filter((s) => s.kind === 'tool' && s.tone === 'check');
  if (checks.length === 0) return 'none';
  if (checks.at(-1)?.failed) return 'failing';
  return checks.some((s) => s.failed) ? 'recovered' : 'first';
}

/** Tool steps of the runs by tone; a failed step counts as `fail`. */
export function toneCounts(events: TraceEvent[]): Record<'read' | 'edit' | 'check' | 'fail', number> {
  const counts = { read: 0, edit: 0, check: 0, fail: 0 };
  for (const e of withRun(events)) {
    for (const s of e.run.steps) {
      if (s.kind !== 'tool') continue;
      counts[s.failed ? 'fail' : s.tone]++;
    }
  }
  return counts;
}

/** The longest time with nothing recorded, and the event that ended it. */
export function longestPause(events: TraceEvent[]): { ms: number; before?: TraceEvent } {
  const sorted = [...events].sort((a, b) => a.start - b.start);
  let best: { ms: number; before?: TraceEvent } = { ms: 0 };
  let end = sorted[0]?.end ?? 0;
  for (const e of sorted.slice(1)) {
    const gap = e.start - end;
    if (gap > best.ms) best = { ms: gap, before: e };
    end = Math.max(end, e.end);
  }
  return best;
}

export interface Pause {
  start: number;
  end: number;
  after: TraceEvent;
  before: TraceEvent;
}

/** The stretches with nothing recorded, in time order; `after` is the event that ends last before the stretch. */
export function pauses(events: TraceEvent[]): Pause[] {
  const [first, ...rest] = [...events].sort((a, b) => a.start - b.start);
  if (first === undefined) return [];
  const out: Pause[] = [];
  let after = first;
  for (const e of rest) {
    if (e.start > after.end) out.push({ start: after.end, end: e.start, after, before: e });
    if (e.end > after.end || (e.end === after.end && e.run !== undefined)) after = e;
  }
  return out;
}

/** Counts the findings of the runs in `events` by their recorded outcome. */
export function outcomes(events: TraceEvent[]): Outcomes {
  const counts: Outcomes = { fixed: 0, dropped: 0, postponed: 0, unknown: 0 };
  for (const e of withRun(events)) {
    for (const f of e.run.findings) {
      if (f.outcome === undefined) counts.unknown++;
      else counts[f.outcome]++;
    }
  }
  return counts;
}

function outcomeSentence(counts: Outcomes, total: number): string {
  const parts: string[] = [];
  if (counts.fixed > 0) parts.push(`${counts.fixed} ${counts.fixed === 1 ? 'was' : 'were'} fixed`);
  if (counts.dropped > 0) parts.push(`${counts.dropped} dropped`);
  if (counts.postponed > 0) parts.push(`${counts.postponed} postponed`);
  if (counts.unknown > 0) parts.push(`${counts.unknown} ${counts.unknown === 1 ? 'has' : 'have'} no recorded outcome`);
  return `Of ${total} ${total === 1 ? 'objection' : 'objections'}, ${parts.join(', ')}.`;
}

/** A title cut to 60 characters, with an ellipsis when it was longer. */
export function clipTitle(title: string): string {
  return title.length > 60 ? `${title.slice(0, 59).trimEnd()}…` : title;
}

/** The job in a few plain sentences, from the recorded events only. */
export function summary(job: TraceJob): string[] {
  const events = job.phases.flatMap((p) => p.events).sort((a, b) => a.start - b.start);
  if (events.length === 0) return [];
  const out: string[] = [];
  const all = span(events);
  const pause = longestPause(events);
  const reviewPhases = job.phases.filter((p) => reviewsOf(p.events).length > 0);
  const changed = reviewPhases.filter((p) => reviewsOf(p.events).some((e) => e.run.verdict === 'changes')).length;
  const pauseNote =
    pause.before && pause.ms > all * 0.25
      ? `, but ${duration(pause.ms)} of that is one pause with nothing recorded, before “${clipTitle(pause.before.title)}”. Without it: ${duration(all - pause.ms)}`
      : '';
  out.push(`It took ${duration(all)} from start to end${pauseNote}.`);
  const n = reviewPhases.length;
  if (n > 0) {
    const asked =
      changed === 0
        ? 'no changes were asked for'
        : `changes were asked for ${changed === n ? 'every time' : changed === 1 ? 'once' : `${changed} times`}`;
    out.push(`The work was checked ${n === 1 ? 'once' : `${n} times`}; ${asked}.`);
  }
  const byEnd = [...events].sort((a, b) => a.end - b.end);
  const lastWord = new Map<string, string>();
  for (const e of reviewsOf(byEnd)) lastWord.set(e.run.agent, e.run.verdict ?? '');
  if (lastWord.size > 0) {
    const words = [...lastWord].map(([agent, v]) => `${agent} ${v === 'approve' ? 'approved' : 'asked for changes'}`);
    out.push(`Last word: ${words.join(', ')}.`);
  }
  const end = byEnd[byEnd.length - 1];
  const merge = byEnd.filter((e) => e.kind === 'merge').at(-1);
  out.push(`It ends with “${end.title}”${merge && merge !== end ? `, after “${merge.title}”` : ''}.`);
  const counts = outcomes(events);
  const total = counts.fixed + counts.dropped + counts.postponed + counts.unknown;
  if (total > 0) out.push(outcomeSentence(counts, total));
  return out;
}
