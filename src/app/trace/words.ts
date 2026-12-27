import type { TraceEvent, TraceFinding } from '../../core/trace';
import { costOf } from './stats';
import { usd } from './time';

const OUTCOME_WORDS: Record<NonNullable<TraceFinding['outcome']> | 'unknown', string> = {
  fixed: 'Fixed',
  dropped: 'Dropped',
  postponed: 'Postponed',
  unknown: 'No recorded outcome',
};

/** `n` with the word for one or for any other count: "1 run", "2 runs", "0 runs". */
export function countOf(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** A phase in one line: its runs, their cost, their objections, and the failed runs when there are any. */
export function phaseLine(events: TraceEvent[]): string {
  const runs = events.filter((e) => e.run !== undefined);
  const objections = runs.reduce((sum, e) => sum + (e.run?.findings.length ?? 0), 0);
  const failed = runs.filter((e) => e.failed).length;
  const parts = [countOf(runs.length, 'run', 'runs'), usd(costOf(events)), countOf(objections, 'objection', 'objections')];
  if (failed > 0) parts.push(`${failed} failed`);
  return parts.join(' · ');
}

/** What became of one objection, with the reason when one is recorded. */
export function outcomeLine(finding: TraceFinding): string {
  const word = OUTCOME_WORDS[finding.outcome ?? 'unknown'];
  return finding.reason ? `${word}: ${finding.reason}` : word;
}
