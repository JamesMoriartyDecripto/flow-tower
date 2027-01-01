import type { TraceEvent, TraceFinding, TraceJob } from '../../core/trace';
import { countOf, outcomeWords } from './words.ts';

export interface Judged {
  answer: 'yes' | 'not yet' | 'no' | 'not recorded';
  line: string;
  events: TraceEvent[];
  /** What proves a yes: a merge, a passed gate, the last check alone, or a recorded outcome. Absent when only reviews approved. */
  proof?: 'merge' | 'gate' | 'checks' | 'outcome';
}

export interface Verdict {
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

/** The last verdict of each agent among these events, with the event that gave it. */
export function lastVerdicts(events: TraceEvent[]): Verdict[] {
  const byAgent = new Map<string, Verdict>();
  for (const e of events) {
    const run = e.run;
    if (run?.verdict !== undefined) byAgent.set(run.agent, { agent: run.agent, verdict: run.verdict, event: e });
  }
  return [...byAgent.values()];
}

function sentenceOf(text: string): string {
  return /[.!?…]$/.test(text) ? text : `${text}.`;
}

/** The events with a successful edit step that ended after the moment; a commit does not count. */
function editsAfter(events: TraceEvent[], moment: number): TraceEvent[] {
  return events.filter((e) => e.kind !== 'commit' && e.run?.steps.some((s) => s.tone === 'edit' && !s.failed && s.end > moment));
}

function laterSetback(events: TraceEvent[], anchor: TraceEvent, subject: string): Judged | undefined {
  const later = events.filter((e) => e.end > anchor.end);
  const failedCheck = later.find((e) => e.kind === 'check' && e.failed);
  if (failedCheck) {
    return { answer: 'not yet', line: `${subject}, but a later check failed.`, events: [anchor, failedCheck] };
  }
  const changed = lastVerdicts(later).filter((v) => v.verdict === 'changes');
  if (changed.length > 0) {
    const names = changed.map((v) => v.agent).join(', ');
    return { answer: 'not yet', line: `${subject}, but ${names} asked for changes later.`, events: [anchor, ...changed.map((v) => v.event)] };
  }
  const edited = editsAfter(events, anchor.end).filter((e) => e !== anchor);
  if (edited.length > 0) {
    return { answer: 'not yet', line: `${subject}, but files changed later.`, events: [anchor, ...edited] };
  }
  return undefined;
}

function judgeOutcome(events: TraceEvent[], outcome: TraceEvent): Judged {
  const line = sentenceOf(outcome.title);
  if (outcome.failed) return { answer: 'no', line, events: [outcome] };
  return laterSetback(events, outcome, 'Recorded as done') ?? { answer: 'yes', line, events: [outcome], proof: 'outcome' };
}

function judgeAfter(events: TraceEvent[], anchor: TraceEvent, merge: TraceEvent | undefined): Judged {
  if (anchor.kind === 'outcome') return judgeOutcome(events, anchor);
  const merged = anchor === merge;
  const subject = merged ? 'Merged' : 'The gate passed';
  const setback = laterSetback(events, anchor, subject);
  if (setback) return setback;
  if (merged) return { answer: 'yes', line: `Merged: ${anchor.title}.`, events: [anchor], proof: 'merge' };
  if (merge) return { answer: 'yes', line: 'Merged, and a later gate passed too.', events: [merge, anchor], proof: 'merge' };
  return { answer: 'yes', line: 'Ready to merge: every check of the gate passed. No merge is recorded.', events: [anchor], proof: 'gate' };
}

/** How the job ended, by fixed rules applied in order to the events of the whole job. */
export function judge(job: TraceJob): Judged {
  const events = eventsOf(job);
  const merge = lastOfKind(events, 'merge');
  const gate = lastOfKind(events, 'gate');
  const passed = gate && !gate.failed ? gate : undefined;
  const outcome = lastOfKind(events, 'outcome');
  const anchors = [merge, passed, outcome].filter((e): e is TraceEvent => e !== undefined).sort((a, b) => a.end - b.end);
  const anchor = anchors.at(-1);
  if (anchor) return judgeAfter(events, anchor, merge);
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
      events: changed.map((v) => v.event),
    };
  }
  const approved = verdicts.length > 0 && verdicts.every((v) => v.verdict === 'approve');
  const latest = verdicts.map((v) => v.event).sort((a, b) => a.end - b.end).at(-1);
  const editedAfter = approved && latest ? editsAfter(events, latest.end).filter((e) => e !== latest) : [];
  if (latest && editedAfter.length > 0) {
    return { answer: 'not yet', line: 'The reviews approved, but files changed later.', events: [latest, ...editedAfter] };
  }
  if (check || approved) {
    const parts = [...(check ? ['The last check passed'] : []), ...(approved ? ['the reviews approved'] : [])];
    parts[0] = parts[0][0].toUpperCase() + parts[0].slice(1);
    const read = [check, ...verdicts.map((v) => v.event)].filter((e): e is TraceEvent => e !== undefined);
    return { answer: 'yes', line: `${parts.join(' and ')}.`, events: read, ...(check && { proof: 'checks' as const }) };
  }
  const lastRun = events.filter((e) => e.run !== undefined).at(-1);
  if (lastRun && (lastRun.failed || lastRun.run?.outcome === 'no end recorded')) {
    const clause = lastRun.run?.outcome ? outcomeWords(lastRun.run.outcome)?.clause : undefined;
    const line = clause ? `The last run did not finish: ${clause}.` : 'The last run did not finish.';
    return { answer: 'no', line, events: [lastRun] };
  }
  return { answer: 'not recorded', line: 'The records do not say how it ended.', events: [] };
}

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
