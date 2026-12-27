import type { TraceEvent, TraceJob, TracePhase, TraceRun } from '../../core/trace';
import { duration, usd } from './time';

export interface Remark {
  text: string;
  events: TraceEvent[];
}

export interface Outcomes {
  fixed: number;
  dropped: number;
  postponed: number;
  unknown: number;
}

type RunEvent = TraceEvent & { run: TraceRun };
type Timed = Pick<TraceEvent, 'start' | 'end'>;
type Fate = 'none' | 'first' | 'recovered' | 'failing';

function withRun(events: TraceEvent[]): RunEvent[] {
  return events.filter((e): e is RunEvent => e.run !== undefined);
}

function reviewsOf(events: TraceEvent[]): RunEvent[] {
  return withRun(events).filter((e) => e.run.verdict !== undefined);
}

function pct(share: number): string {
  return `${Math.round(share * 100)}%`;
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    groups.set(k, [...(groups.get(k) ?? []), item]);
  }
  return groups;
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

/** From the first start to the last end. */
export function span(events: Timed[]): number {
  if (events.length === 0) return 0;
  return Math.max(...events.map((e) => e.end)) - Math.min(...events.map((e) => e.start));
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

/** Plain remarks from fixed rules, each with the events it is about. Shares are skipped when the total is zero. */
export function remarks(phases: TracePhase[]): Remark[] {
  const events = phases.flatMap((p) => p.events);
  const runs = withRun(events);
  if (runs.length === 0) return [];
  const out: Remark[] = [];
  const cost = costOf(events).known ?? 0;
  const unknown = runs.filter((e) => e.run.cost === undefined);
  if (unknown.length > 0) {
    const n = unknown.length;
    out.push({
      text: `${n} ${n === 1 ? 'run has' : 'runs have'} an unknown cost: the total is a minimum.`,
      events: unknown,
    });
  }
  const top = phases
    .map((phase) => ({ phase, cost: costOf(phase.events).known ?? 0 }))
    .sort((a, b) => b.cost - a.cost)[0];
  if (phases.length > 1 && cost > 0 && top.cost / cost >= 0.3) {
    out.push({
      text: `${top.phase.name} took ${pct(top.cost / cost)} of the model cost (${usd(top.cost)} of ${usd(cost)}).`,
      events: withRun(top.phase.events),
    });
  }
  const dear = [...runs].sort((a, b) => (b.run.cost ?? 0) - (a.run.cost ?? 0))[0];
  const dearCost = dear.run.cost ?? 0;
  if (runs.length > 4 && cost > 0 && dearCost / cost >= 0.08) {
    out.push({
      text: `One run cost ${usd(dearCost)}, ${pct(dearCost / cost)} of the total: ${dear.title}.`,
      events: [dear],
    });
  }
  const all = span(events);
  const wait = all - busy(events);
  if (all > 0 && wait / all >= 0.3) {
    out.push({
      text: `For ${duration(wait)} of ${duration(all)} nothing was recorded as running. The cause is not logged.`,
      events: [],
    });
  }
  const failed = runs.filter((e) => e.failed);
  if (failed.length > 0) {
    out.push({
      text: `${failed.length} of ${runs.length} ${runs.length === 1 ? 'run' : 'runs'} did not finish.`,
      events: failed,
    });
  }
  const rounds = phases
    .filter((p) => reviewsOf(p.events).length > 0)
    .map((phase) => ({ phase, objections: objectionsIn(reviewsOf(phase.events)) }));
  const first = rounds[0];
  const last = rounds[rounds.length - 1];
  if (rounds.length > 1 && (first.objections > 0 || last.objections > 0)) {
    const stalled = last.objections >= first.objections ? ': they did not go down' : '';
    out.push({
      text: `Objections went from ${first.objections} in ${first.phase.name} to ${last.objections} in ${last.phase.name}${stalled}.`,
      events: [...reviewsOf(first.phase.events), ...reviewsOf(last.phase.events)],
    });
  }
  const reviews = reviewsOf(events).filter((e) => !e.failed);
  for (const [agent, list] of groupBy(reviews, (e) => e.run.agent)) {
    const counts = list.map((e) => e.run.findings.length);
    const lo = Math.min(...counts);
    const hi = Math.max(...counts);
    if (list.length > 3 && lo > 2) {
      out.push({
        text: `${agent} raised ${lo === hi ? lo : `${lo} to ${hi}`} objections in each of its ${list.length} reviews, never fewer.`,
        events: list,
      });
    }
  }
  const high = runs.filter((e) => e.run.findings.some((f) => f.severity === 'high'));
  if (high.length > 0) {
    const n = high.reduce((sum, e) => sum + e.run.findings.filter((f) => f.severity === 'high').length, 0);
    out.push({
      text: `${n} high-severity ${n === 1 ? 'objection' : 'objections'}, in ${high.length} ${high.length === 1 ? 'review' : 'reviews'}.`,
      events: high,
    });
  }
  const still = runs.filter((e) => checkFate(e.run) === 'failing');
  if (still.length > 0) {
    out.push({
      text: `${still.length} ${still.length === 1 ? 'run' : 'runs'} ended with the last check failing.`,
      events: still,
    });
  }
  const scripts = events.filter((e) => e.who === 'script' && e.failed);
  if (scripts.length > 0) {
    out.push({
      text: `${scripts.length} script ${scripts.length === 1 ? 'step' : 'steps'} failed: ${scripts.slice(0, 3).map((e) => e.title).join(', ')}.`,
      events: scripts,
    });
  }
  const byFile = new Map<string, RunEvent[]>();
  for (const e of runs) {
    for (const f of e.run.files) byFile.set(f, [...(byFile.get(f) ?? []), e]);
  }
  const hot = [...byFile].sort((a, b) => b[1].length - a[1].length)[0];
  if (hot && hot[1].length > 2) {
    out.push({
      text: `${hot[0]} was touched by ${hot[1].length} runs, more than any other file.`,
      events: hot[1],
    });
  }
  return out;
}

function objectionsIn(runs: RunEvent[]): number {
  return runs.reduce((sum, e) => sum + e.run.findings.length, 0);
}

function outcomeSentence(counts: Outcomes, total: number): string {
  const parts: string[] = [];
  if (counts.fixed > 0) parts.push(`${counts.fixed} ${counts.fixed === 1 ? 'was' : 'were'} fixed`);
  if (counts.dropped > 0) parts.push(`${counts.dropped} dropped`);
  if (counts.postponed > 0) parts.push(`${counts.postponed} postponed`);
  if (counts.unknown > 0) parts.push(`${counts.unknown} ${counts.unknown === 1 ? 'has' : 'have'} no recorded outcome`);
  return `Of ${total} ${total === 1 ? 'objection' : 'objections'}, ${parts.join(', ')}.`;
}

function clip(title: string): string {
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
      ? `, but ${duration(pause.ms)} of that is one pause with nothing recorded, before “${clip(pause.before.title)}”. Without it: ${duration(all - pause.ms)}`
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
