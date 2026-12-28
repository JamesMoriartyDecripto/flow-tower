import type { TraceEvent } from '../../../core/trace';
import { laneRows, type Lane } from '../barModel';
import { busy, span } from '../stats';
import { rowsOf, trackOf, tracksOf } from '../view';

const MIN = 60e3;
const SECOND = 1e3;

interface Gap {
  ms: number;
  after: TraceEvent;
}

/** The time with nothing running between `events`, each gap with the event that ended it. */
function gapsOf(events: TraceEvent[]): Gap[] {
  const sorted = [...events].sort((a, b) => a.start - b.start);
  const gaps: Gap[] = [];
  let reach: TraceEvent | undefined;
  for (const e of sorted) {
    if (reach && e.start > reach.end) gaps.push({ ms: e.start - reach.end, after: reach });
    if (!reach || e.end > reach.end) reach = e;
  }
  return gaps;
}

/** Span, agent busy time, check time added on top of it, and the pauses of a second or more. */
export function timeShares(events: TraceEvent[]): { all: number; agents: number; checks: number; waiting: number } {
  const runs = events.filter((e) => e.run !== undefined);
  const checkEvents = events.filter((e) => e.kind === 'check');
  const agents = busy(runs);
  const checks = busy([...runs, ...checkEvents]) - agents;
  const waiting = gapsOf(events)
    .filter((g) => g.ms >= SECOND)
    .reduce((sum, g) => sum + g.ms, 0);
  return { all: span(events), agents, checks, waiting };
}

/** One lane per agent that ran, the busiest `max - 1` of them when there are more; the rest share `other agents`. */
export function agentLanes(events: TraceEvent[], max = 6): Lane[] {
  const runs = events.filter((e) => e.run !== undefined);
  const tracks = tracksOf(runs);
  if (tracks.length <= max) return laneRows(runs, tracks);
  const busyOf = (track: string) => busy(runs.filter((e) => trackOf(e) === track));
  const kept = new Set([...tracks].sort((a, b) => busyOf(b) - busyOf(a)).slice(0, max - 1));
  const rest = runs.filter((e) => !kept.has(trackOf(e)));
  return [...laneRows(runs, tracks.filter((t) => kept.has(t))), { track: 'other agents', ...rowsOf(rest) }];
}

function minutes(ms: number): string {
  return `${Math.round(ms / MIN)} min`;
}

export function waitLength(ms: number): string {
  const min = ms / MIN;
  return `${min < 10 ? min.toFixed(1) : Math.round(min)} min`;
}

function clipTitle(title: string): string {
  return title.length > 60 ? `${title.slice(0, 59).trimEnd()}…` : title;
}

function afterPhrase(event: TraceEvent): string {
  if (event.run) return `a run of ${event.run.agent}${event.failed ? ' that did not finish' : ''}`;
  return `“${clipTitle(event.title)}”`;
}

/** The plain-language summary of the time shares, and of the longest wait when it is a minute or more. */
export function timeNote(events: TraceEvent[]): string {
  const shares = timeShares(events);
  const parts = [`agents worked ${minutes(shares.agents)}`];
  if (shares.checks > 0) parts.push(`automatic checks took ${minutes(shares.checks)}`);
  if (shares.waiting > 0) parts.push(`nothing was running for ${minutes(shares.waiting)}`);
  const head = parts.slice(0, -1);
  const list = head.length > 0 ? `${head.join(', ')} and ${parts.at(-1)}` : parts[0];
  let note = `Of ${minutes(shares.all)}, ${list}.`;
  const longest = gapsOf(events).reduce<Gap | undefined>((best, g) => (!best || g.ms > best.ms ? g : best), undefined);
  if (longest && longest.ms >= MIN) {
    note += ` The longest wait, ${waitLength(longest.ms)}, came after ${afterPhrase(longest.after)}.`;
  }
  return note;
}
