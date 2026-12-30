import type { AnalysisView } from '../../../core/analysis-query';
import type { TraceEvent, TraceJob } from '../../../core/trace';
import type { TraceJobSummary } from '../../../server/trace-db';
import { focusedEvents, shownEvents } from '../selectors';
import { filtersText } from '../replay';
import { comparisonOf, summaryOf, type Comparison } from '../normal';
import { trend, type Trend } from '../trend';
import { eventsOf } from '../view';
import { jobPlace } from '../words';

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
    scope: names.length > 0 ? `This PDF covers part of the job: ${names.join('; ')}. ${focused.length} of ${total} events.` : undefined,
  };
}

const stamp = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** The lines under the title of the printed Analysis: tower and project, the job, and when it ran from start to end in UTC. */
export function headerOf(job: TraceJob): string[] {
  const events = eventsOf(job);
  const lines = [jobPlace(job), job.job ? `Job ${job.job}` : ''];
  if (events.length > 0) {
    const start = Math.min(...events.map((e) => e.start));
    const end = Math.max(...events.map((e) => e.end));
    lines.push(`${stamp.format(start)} to ${stamp.format(end)} UTC`);
  }
  return lines.filter((line) => line !== '');
}
