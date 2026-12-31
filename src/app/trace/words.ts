import type { TraceEvent, TraceFinding } from '../../core/trace.ts';
import { costOf, type Cost } from './stats.ts';
import { duration, usd } from './time.ts';

const OUTCOME_WORDS: Record<NonNullable<TraceFinding['outcome']> | 'unknown', string> = {
  fixed: 'Fixed',
  dropped: 'Dropped',
  postponed: 'Postponed',
  unknown: 'No recorded outcome',
};

const RUN_OUTCOME_WORDS: Record<string, { cause: string; clause: string }> = {
  'truncated-answer': { cause: 'the answer was cut at its limit', clause: 'its answer was cut at its limit' },
  'step-cap': { cause: 'stopped at the step limit', clause: 'it stopped at the step limit' },
  'no-verdict': { cause: 'gave no verdict', clause: 'it gave no verdict' },
  'empty-answer': { cause: 'gave an empty answer', clause: 'it gave an empty answer' },
  interrupted: { cause: 'interrupted', clause: 'it was interrupted' },
  crash: { cause: 'crashed', clause: 'it crashed' },
};

/** The words of a run outcome, as a cause ("crashed") or as a clause ("it crashed"); undefined for an outcome with no words. */
export function outcomeWords(outcome: string): { cause: string; clause: string } | undefined {
  return RUN_OUTCOME_WORDS[outcome];
}

/** `n` with the word for one or for any other count: "1 run", "2 runs", "0 runs". */
export function countOf(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** A token count in words: "950", "46k", "1.2M". */
export function tokens(n: number): string {
  if (n < 1000) return String(n);
  const thousands = Math.round(n / 1e3);
  if (thousands < 1000) return `${thousands}k`;
  return `${(n / 1e6).toFixed(1)}M`;
}

/** A call's duration in words: "5.2 s" under 10 s, "60 s" under 2 minutes, then as `duration`. */
export function callTime(ms: number): string {
  const seconds = Math.round(ms / 1e3);
  if (ms === 0) return '0 s';
  if (ms < 50) return 'under 0.1 s';
  if (ms < 9950) return `${(ms / 1e3).toFixed(1)} s`;
  if (seconds < 120) return `${seconds} s`;
  return duration(ms);
}

/** A cost in words: "unknown", "$1.23", or "at least $1.23" when some runs have no cost. */
export function costText({ known, unknown }: Cost): string {
  if (known === undefined) return 'unknown';
  return `${unknown > 0 ? 'at least ' : ''}${usd(known)}`;
}

/** A phase in one line: its runs, their cost, their objections, and the failed runs when there are any. */
export function phaseLine(events: TraceEvent[]): string {
  const runs = events.filter((e) => e.run !== undefined);
  const objections = runs.reduce((sum, e) => sum + (e.run?.findings.length ?? 0), 0);
  const failed = runs.filter((e) => e.failed).length;
  const parts = [countOf(runs.length, 'run', 'runs'), costText(costOf(events)), countOf(objections, 'objection', 'objections')];
  if (failed > 0) parts.push(`${failed} failed`);
  return parts.join(' · ');
}

/** A job's name in a select: "flow-tower #525" for a numeric job, "flow-tower · name" for another. */
export function jobLabel({ source, project, job }: { source: string; project?: string | null; job?: string | null }): string {
  const name = project ?? source;
  if (!job) return name;
  return /^\d+$/.test(job) ? `${name} #${job}` : `${name} · ${job}`;
}

/** A job's tower and project in one line, e.g. "Flow Tower · flow-tower"; either part may be missing. */
export function jobPlace(job: { tower?: string | null; project?: string | null }): string {
  return [job.tower, job.project].filter(Boolean).join(' · ');
}

/** The panel that stands in for Trace and Analysis when no job of this tower is recorded. */
export function emptyTraceText(tower: string, unnamed: number, own: number, others: number): { title: string; line: string; unnamed?: string } {
  if (own > 0) return { title: 'No job open', line: `Choose a job of ${tower}:`, unnamed: unnamedNote(unnamed) };
  return {
    title: others > 0 ? `Nothing recorded for ${tower} in this project yet` : `Nothing recorded for ${tower} yet`,
    line: "Jobs appear here when the system this tower describes records them under this tower's name.",
    unnamed: unnamedNote(unnamed),
  };
}

function unnamedNote(unnamed: number): string | undefined {
  return unnamed > 0 ? `${unnamed} recorded jobs name no tower.` : undefined;
}

/** What became of one objection, with the reason when one is recorded. */
export function outcomeLine(finding: TraceFinding): string {
  const word = OUTCOME_WORDS[finding.outcome ?? 'unknown'];
  return finding.reason ? `${word}: ${finding.reason}` : word;
}
