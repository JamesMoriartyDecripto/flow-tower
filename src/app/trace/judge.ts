import type { TraceEvent, TraceFinding, TraceJob } from '../../core/trace';
import { countOf } from './words';

export interface Judged {
  answer: 'yes' | 'not yet' | 'no' | 'not recorded';
  line: string;
  events: TraceEvent[];
}

interface Verdict {
  agent: string;
  verdict: 'approve' | 'changes';
  event: TraceEvent;
}

function eventsOf(job: TraceJob): TraceEvent[] {
  return job.phases.flatMap((p) => p.events).sort((a, b) => a.end - b.end);
}

function lastOfKind(events: TraceEvent[], kind: string): TraceEvent | undefined {
  return events.filter((e) => e.kind === kind).at(-1);
}

/** The last verdict of each reviewing agent, in the order the agents last reported. */
function lastVerdicts(events: TraceEvent[]): Verdict[] {
  const byAgent = new Map<string, Verdict>();
  for (const e of events) {
    const run = e.run;
    if (run?.verdict !== undefined) byAgent.set(run.agent, { agent: run.agent, verdict: run.verdict, event: e });
  }
  return [...byAgent.values()];
}

/** How the job ended, by fixed rules applied in order to the events of the whole job. */
export function judge(job: TraceJob): Judged {
  const events = eventsOf(job);
  const merge = lastOfKind(events, 'merge');
  if (merge && !events.some((e) => e.failed && e.end > merge.end)) {
    return { answer: 'yes', line: `Merged: ${merge.title}.`, events: [merge] };
  }
  const gate = lastOfKind(events, 'gate');
  if (gate && !gate.failed) {
    return { answer: 'yes', line: 'Ready to merge: every check of the gate passed. No merge is recorded.', events: [gate] };
  }
  if (gate) {
    return { answer: 'not yet', line: gate.note ? `The gate said no: ${gate.note}.` : 'The gate said no.', events: [gate] };
  }
  const check = lastOfKind(events, 'check');
  if (check?.failed) {
    return { answer: 'no', line: 'The last check of the project failed.', events: [check] };
  }
  const verdicts = lastVerdicts(events);
  const changed = verdicts.filter((v) => v.verdict === 'changes');
  if (changed.length > 0) {
    return {
      answer: 'not yet',
      line: `${changed.map((v) => v.agent).join(', ')} still asked for changes at the end.`,
      events: verdicts.map((v) => v.event),
    };
  }
  const approved = verdicts.length > 0 && verdicts.every((v) => v.verdict === 'approve');
  if (check || approved) {
    const parts = [...(check ? ['The last check passed'] : []), ...(approved ? ['the reviews approved'] : [])];
    parts[0] = parts[0][0].toUpperCase() + parts[0].slice(1);
    const read = [check, ...verdicts.map((v) => v.event)].filter((e): e is TraceEvent => e !== undefined);
    return { answer: 'yes', line: `${parts.join(' and ')}.`, events: read };
  }
  const lastRun = events.filter((e) => e.run !== undefined).at(-1);
  if (lastRun?.run?.outcome === 'no end recorded') {
    return { answer: 'no', line: 'The last run did not finish.', events: [lastRun] };
  }
  return { answer: 'not recorded', line: 'The records do not say how it ended.', events: [] };
}

/** The runs whose findings match `keep`, with the number of matching findings. */
function findingsWith(events: TraceEvent[], keep: (f: TraceFinding) => boolean): { count: number; events: TraceEvent[] } {
  let count = 0;
  const raisers: TraceEvent[] = [];
  for (const e of events) {
    const n = e.run?.findings.filter(keep).length ?? 0;
    if (n === 0) continue;
    count += n;
    raisers.push(e);
  }
  return { count, events: raisers };
}

/** Objections of the job that were postponed or have no recorded outcome, each with the runs that raised them. */
export function openItems(job: TraceJob): { text: string; events: TraceEvent[] }[] {
  const events = eventsOf(job);
  const items: { text: string; events: TraceEvent[] }[] = [];
  const postponed = findingsWith(events, (f) => f.outcome === 'postponed');
  if (postponed.count > 0) {
    items.push({ text: `${countOf(postponed.count, 'objection postponed', 'objections postponed')}.`, events: postponed.events });
  }
  const recorded = findingsWith(events, (f) => f.outcome !== undefined).count > 0;
  if (recorded) {
    const unknown = findingsWith(events, (f) => f.outcome === undefined);
    if (unknown.count > 0) {
      items.push({ text: `${countOf(unknown.count, 'objection', 'objections')} with no recorded outcome.`, events: unknown.events });
    }
  } else {
    const all = findingsWith(events, () => true);
    if (all.count > 0) {
      const verb = all.count === 1 ? 'was' : 'were';
      items.push({ text: `What became of the ${countOf(all.count, 'objection', 'objections')} ${verb} not recorded.`, events: all.events });
    }
  }
  return items;
}
