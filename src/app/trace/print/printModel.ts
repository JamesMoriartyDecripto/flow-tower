import type { AnalysisView } from '../../../core/analysis-query';
import type { TraceEvent, TraceJob } from '../../../core/trace';
import type { TraceJobSummary } from '../../../server/trace-db';
import { focusedEvents, shownEvents } from '../selectors';
import { filtersText } from '../replay';
import { comparisonOf, summaryOf, type Comparison } from '../normal';
import { trend, type Trend } from '../trend';
import { eventsOf } from '../view';

const NONE = new Set<string>();

export interface PaperView {
  focused: TraceEvent[];
  comparison: Comparison | undefined;
  trend: Trend[] | undefined;
  scope: string | undefined;
}

/** What the printed Analysis of `job` shows for `view`: the events in view, the usual, the trend, and the sentence for a part of the job. */
export function viewOnPaper(job: TraceJob, jobs: TraceJobSummary[], view: AnalysisView): PaperView {
  const hidden = new Set(view.hidden);
  const focused = focusedEvents(shownEvents(job, view.range, hidden), NONE, view.query);
  const names = filtersText({ range: view.range, hidden, picked: NONE, query: view.query });
  const summary = summaryOf(job, jobs);
  const total = eventsOf(job).length;
  return {
    focused,
    comparison: comparisonOf(job, jobs),
    trend: summary && trend(summary, jobs),
    scope: names.length > 0 && focused.length < total ? `This PDF covers part of the job: ${names.join('; ')}. ${focused.length} of ${total} events.` : undefined,
  };
}

const day = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' });

/** The line under the title of the printed Analysis: when the job ran, from start to end in UTC; the day is written once when both fall on it. */
export function headerOf(job: TraceJob): string[] {
  const events = eventsOf(job);
  if (events.length === 0) return [];
  let start = Infinity;
  let end = -Infinity;
  for (const e of events) {
    if (e.start < start) start = e.start;
    if (e.end > end) end = e.end;
  }
  const from = `${day.format(start)}, ${clock.format(start)}`;
  const to = day.format(start) === day.format(end) ? clock.format(end) : `${day.format(end)}, ${clock.format(end)}`;
  return [`${from} to ${to} UTC`];
}
