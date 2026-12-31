import type { TraceEvent, TracePhase } from '../../../core/trace';
import { cutAnswers } from '../modelCalls';
import { reviewRounds, type ReviewRound } from '../chartRows';
import { nodeRows, proposals, type NodeRow } from '../nodeRows';
import { percent } from '../normal';
import { pauses, type Pause } from '../stats';
import { duration, usd } from '../time';
import { countOf } from '../words';
import { timeShares, waitLength } from './timeModel';
import { cutCost } from './tries';

export interface Improvement {
  text: string;
  why: string;
  events: TraceEvent[];
  node?: string;
}

const MIN = 60e3;
const MIN_WAIT_SHARE = 0.15;
const MIN_WAIT = 2 * MIN;
const SECOND = 1e3;

type Cut = ReturnType<typeof cutCost>;

function cutOf(events: TraceEvent[]): Cut | undefined {
  const cut = cutCost(events);
  return cut.count >= 2 || (cut.count === 1 && cut.lost > 0) ? cut : undefined;
}

function joinNames(names: string[]): string {
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

function cutImprovement(events: TraceEvent[], cut: Cut): Improvement {
  const agents = cutAnswers(events)
    .filter((a) => a.cut > 0)
    .map((a) => a.agent);
  const one = agents.length === 1;
  const cost = cut.cost !== undefined && cut.cost > 0 ? usd(cut.cost) : undefined;
  const share = cost && cut.share ? `${percent(cut.share)} of the cost` : undefined;
  const costParts = [cost, share].filter((p): p is string => p !== undefined);
  const costNote = costParts.length > 0 ? `: ${costParts.join(', ')}` : '';
  const lostNote = cut.lost > 0 ? ` ${countOf(cut.lost, 'run was lost for good', 'runs were lost for good')}.` : '';
  return {
    text: `Raise the answer limit of ${joinNames(agents)}, or give ${one ? 'it' : 'them'} less to read.`,
    why: `${countOf(cut.count, 'answer was cut short', 'answers were cut short')}${costNote}.${lostNote}`,
    events: cut.runs,
  };
}

function lookText(row: NodeRow, look: string): string {
  const name = row.node ?? row.agent;
  return look.startsWith('its') ? `Look at the ${name}'s${look.slice(3)}.` : `Look at ${look}.`;
}

function proposalImprovements(events: TraceEvent[], cutCounted: boolean): Improvement[] {
  return proposals(nodeRows(events))
    .filter((p) => !(cutCounted && p.kind === 'cut'))
    .map((p) => ({ text: lookText(p.row, p.look), why: p.text, events: p.events, node: p.row.node }));
}

function lateRoundNames(count: number): string {
  if (count === 1) return 'review 2 is needed';
  if (count === 2) return 'reviews 2 and 3 are needed';
  return 'the reviews after the first are needed';
}

function lateImprovement(phases: TracePhase[]): Improvement[] {
  const rounds = reviewRounds(phases);
  if (rounds.length < 2) return [];
  const later: ReviewRound[] = rounds.slice(1);
  const objections = later.flatMap((r) => r.objections);
  const kept = objections.some((o) => o.finding.outcome === 'fixed' || o.finding.outcome === 'postponed');
  const unrecorded = objections.some((o) => o.finding.outcome === undefined);
  if (objections.length === 0 || kept || unrecorded) return [];
  const many = later.length > 1;
  const whose = many ? 'their' : 'its';
  const costs = later.flatMap((r) => r.cost.known ?? []);
  const cost = costs.reduce((sum, c) => sum + c, 0);
  const lost = later.reduce((sum, r) => sum + r.lost, 0);
  const answers = later.reduce((sum, r) => sum + r.runs.filter((e) => !e.failed).length + r.lost, 0);
  const lostNote = lost > 0 ? ` ${lost} of ${whose} ${answers} answers ${lost === 1 ? 'was' : 'were'} lost.` : '';
  const fixedNote = `of ${whose} objections was fixed.`;
  const partial = costs.length < later.length || later.some((r) => r.cost.unknown > 0);
  const why = costs.length === 0 ? `None ${fixedNote}` : `${many ? 'They' : 'It'} cost ${partial ? 'at least ' : ''}${usd(cost)} and none ${fixedNote}`;
  return [
    {
      text: `Check whether ${lateRoundNames(later.length)}.`,
      why: `${why}${lostNote}`,
      events: later.flatMap((r) => r.runs),
    },
  ];
}

function askedByPerson(event: TraceEvent): boolean {
  return event.who === 'person' || event.run?.askedBy === 'person';
}

function longestOf(waits: Pause[]): Pause | undefined {
  return waits.reduce<Pause | undefined>((best, p) => (!best || p.end - p.start > best.end - best.start ? p : best), undefined);
}

function waitImprovement(events: TraceEvent[]): Improvement[] {
  const shares = timeShares(events);
  const waits = pauses(events).filter((p) => p.end - p.start >= SECOND && !askedByPerson(p.before));
  const waiting = waits.reduce((sum, p) => sum + p.end - p.start, 0);
  if (waiting < MIN_WAIT || waiting < shares.all * MIN_WAIT_SHARE) return [];
  const longest = longestOf(waits);
  if (!longest) return [];
  return [
    {
      text: longest.after.failed ? 'Restart sooner when a run is lost.' : 'Start the next step sooner.',
      why: `Nothing was running for ${duration(waiting)} of ${duration(shares.all)}, ${waitLength(longest.end - longest.start)} of them at once.`,
      events: [longest.after, longest.before],
    },
  ];
}

/** What to improve in the job, in order: answers cut at their limit, the node proposals, late review rounds, then waits. */
export function improvements(phases: TracePhase[]): Improvement[] {
  const events = phases.flatMap((p) => p.events);
  const cut = cutOf(events);
  return [
    ...(cut ? [cutImprovement(events, cut)] : []),
    ...proposalImprovements(events, cut !== undefined),
    ...lateImprovement(phases),
    ...waitImprovement(events),
  ];
}
