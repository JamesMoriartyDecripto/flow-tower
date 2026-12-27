import type { TraceEvent, TraceFinding, TraceRun } from '../../core/trace';
import { checkFate, costOf } from './stats';
import { countOf } from './words';
import { usd } from './time';

export interface Point {
  text: string;
  events: TraceEvent[];
  cost?: number;
}

type RunEvent = TraceEvent & { run: TraceRun };

const OUTCOME_WORDS: Record<string, string> = {
  'truncated-answer': 'the answer was cut at its limit',
  'step-cap': 'stopped at the step limit',
  'no-verdict': 'gave no verdict',
  'empty-answer': 'gave an empty answer',
  interrupted: 'interrupted',
  crash: 'crashed',
};

function runsOf(events: TraceEvent[]): RunEvent[] {
  return events.filter((e): e is RunEvent => e.run !== undefined);
}

function tally(runs: RunEvent[], keep: (f: TraceFinding) => boolean): { count: number; events: RunEvent[] } {
  const raisers = runs.filter((e) => e.run.findings.some(keep));
  const count = raisers.reduce((sum, e) => sum + e.run.findings.filter(keep).length, 0);
  return { count, events: raisers };
}

function unfinished(runs: RunEvent[]): Point[] {
  const byAgent = new Map<string, RunEvent[]>();
  for (const e of runs.filter((r) => r.failed)) {
    byAgent.set(e.run.agent, [...(byAgent.get(e.run.agent) ?? []), e]);
  }
  return [...byAgent].map(([agent, events]) => {
    const all = runs.filter((r) => r.run.agent === agent).length;
    const cost = costOf(events);
    const outcomes = new Map<string, number>();
    for (const e of events) {
      const outcome = e.run.outcome ?? 'no end recorded';
      outcomes.set(outcome, (outcomes.get(outcome) ?? 0) + 1);
    }
    const counted = outcomes.size > 1;
    const words = [...outcomes].map(([outcome, n]) => `${counted ? `${n} ` : ''}${OUTCOME_WORDS[outcome] ?? outcome}`).join(', ');
    const priced = cost.known === undefined ? '' : `, ${usd(cost.known)}`;
    return {
      text: `${agent}: ${events.length} of ${countOf(all, 'run', 'runs')} did not finish (${words})${priced}.`,
      events,
      cost: cost.known,
    };
  });
}

function checkFailures(sorted: TraceEvent[]): Point[] {
  const checks = sorted.filter((e) => e.kind === 'check');
  const failed = checks.filter((e) => e.failed);
  if (failed.length === 0) return [];
  const passedLater = checks.slice(checks.indexOf(failed[0]) + 1).some((e) => !e.failed);
  return [
    {
      text: `${failed.length} of ${countOf(checks.length, 'check', 'checks')} failed${passedLater ? ', passed later' : ''}.`,
      events: failed,
    },
  ];
}

function scriptFailures(sorted: TraceEvent[]): Point[] {
  const failed = sorted.filter(
    (e) => e.who === 'script' && e.failed && e.run === undefined && e.kind !== 'check' && e.kind !== 'gate',
  );
  const byKind = new Map<string, TraceEvent[]>();
  for (const e of failed) byKind.set(e.kind, [...(byKind.get(e.kind) ?? []), e]);
  return [...byKind].map(([kind, events]) => ({
    text: `${kind}: ${countOf(events.length, 'script step failed', 'script steps failed')}.`,
    events,
  }));
}

function failingRuns(runs: RunEvent[]): Point[] {
  const still = runs.filter((e) => checkFate(e.run) === 'failing');
  if (still.length === 0) return [];
  return [
    {
      text: `${countOf(still.length, 'run', 'runs')} ended with the last check failing.`,
      events: still,
      cost: costOf(still).known,
    },
  ];
}

function seriousOpen(runs: RunEvent[]): Point[] {
  const open = tally(runs, (f) => f.severity === 'high' && f.outcome !== 'dropped');
  if (open.count === 0) return [];
  return [
    {
      text: `${countOf(open.count, 'serious objection was', 'serious objections were')} right or are still open.`,
      events: open.events,
    },
  ];
}

function falseAlarms(runs: RunEvent[]): Point[] {
  const agents = [...new Set(runs.map((e) => e.run.agent))];
  return agents.flatMap((agent) => {
    const mine = runs.filter((e) => e.run.agent === agent);
    const outs = mine.flatMap((e) => e.run.findings).filter((f) => f.outcome !== undefined);
    if (outs.length < 3) return [];
    const dropped = outs.filter((f) => f.outcome === 'dropped').length;
    if (2 * dropped <= outs.length) return [];
    return [
      {
        text: `${agent}: ${dropped} of its ${outs.length} objections were dropped as wrong.`,
        events: mine.filter((e) => e.run.findings.some((f) => f.outcome === 'dropped')),
      },
    ];
  });
}

/** What went wrong in the job, worst first: by the cost of the events, then by their count. */
export function wrong(events: TraceEvent[]): Point[] {
  const sorted = [...events].sort((a, b) => a.end - b.end);
  const runs = runsOf(sorted);
  const points = [
    ...unfinished(runs),
    ...checkFailures(sorted),
    ...scriptFailures(sorted),
    ...failingRuns(runs),
    ...seriousOpen(runs),
    ...falseAlarms(runs),
  ];
  return points.sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0) || b.events.length - a.events.length);
}

/** What went well in the job: each point holds only when its facts are recorded. */
export function well(events: TraceEvent[]): Point[] {
  const sorted = [...events].sort((a, b) => a.end - b.end);
  const runs = runsOf(sorted);
  const checks = sorted.filter((e) => e.kind === 'check');
  const lastVerdicts = new Map<string, RunEvent>();
  for (const e of runs) {
    if (e.run.verdict !== undefined) lastVerdicts.set(e.run.agent, e);
  }
  const last = [...lastVerdicts.values()];
  const fixed = tally(runs, (f) => f.outcome === 'fixed');
  const judged = runs.some((e) => e.run.findings.some((f) => f.outcome !== undefined));
  const out: Point[] = [];
  if (checks.length > 0 && checks.every((e) => !e.failed)) {
    out.push({ text: `${countOf(checks.length, 'check passed', 'checks passed')}, none failed.`, events: checks });
  }
  if (runs.length >= 2 && runs.every((e) => !e.failed)) {
    out.push({ text: `${countOf(runs.length, 'run', 'runs')} finished.`, events: runs });
  }
  if (last.length > 0 && last.every((e) => e.run.verdict === 'approve')) {
    out.push({ text: 'Every reviewer approved in the end.', events: last });
  }
  if (fixed.count > 0) {
    out.push({ text: `${countOf(fixed.count, 'objection', 'objections')} led to a fix.`, events: fixed.events });
  }
  const seriousRight = tally(runs, (f) => f.severity === 'high' && f.outcome === 'fixed').count > 0;
  if (last.length > 0 && judged && !seriousRight) {
    out.push({ text: 'No serious objection was right.', events: [] });
  }
  return out;
}
