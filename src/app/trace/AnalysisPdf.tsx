import { useEffect, useState } from 'react';
import { analysisQuery, type AnalysisView } from '../../core/analysis-query';
import type { TraceJob } from '../../core/trace';
import type { TraceJobSummary } from '../../server/trace-db';
import { usePdfDownload } from '../hud/usePdfDownload';
import { STATIC } from '../staticData';
import { openWithJob } from './print/handover';

const TITLE = 'Download this Analysis as a PDF. No prompts, answers or tool results; file names, reports, objections and the text of your search can appear.';
const BLOCKED = 'The browser blocked the new tab. Allow pop-ups for this page and try again.';

/** What the PDF button of Analysis needs from the screen besides the job. */
export interface PdfView {
  jobs: TraceJobSummary[];
  range: [number, number];
  hidden: Set<string>;
  query: string;
  fromFile: boolean;
}

/** The PDF button of Analysis: a recorded job is printed by the server; a job opened from a file goes to a print tab of its own. */
export function AnalysisPdf({ job, jobs, range, hidden, query, fromFile }: PdfView & { job: TraceJob }) {
  const pdf = usePdfDownload<string>();
  const { cancel } = pdf;
  const [blocked, setBlocked] = useState(false);
  useEffect(() => () => {
    cancel();
    setBlocked(false);
  }, [job, cancel]);
  const view: AnalysisView = { source: job.source, project: job.project ?? null, job: job.job ?? null, range, hidden: [...hidden], query };
  const params = analysisQuery(view).toString();
  const save = () => {
    if (fromFile || STATIC) setBlocked(!openWithJob(job, jobs, view));
    else void pdf.download(params, `?${params}`, 'analysis.pdf');
  };
  const failed = pdf.job.kind === 'fallback' || pdf.job.kind === 'failed';
  return (
    <div className="analysis-pdf">
      <button className="btn" title={TITLE} aria-description={TITLE} disabled={pdf.busy} onClick={save}>PDF</button>
      <span role="status">{blocked ? BLOCKED : pdf.status}</span>
      {pdf.busy && <button className="btn" onClick={cancel}>Cancel</button>}
      {failed && <button className="btn primary" onClick={() => window.open(`/?${params}&print=1`, '_blank', 'noopener')}>Print view</button>}
    </div>
  );
}
