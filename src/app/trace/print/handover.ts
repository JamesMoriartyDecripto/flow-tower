import type { AnalysisView } from '../../../core/analysis-query';
import type { TraceJob } from '../../../core/trace';
import type { TraceJobSummary } from '../../../server/trace-db';

/** What the opener sends the print tab: the job, the list it is compared with, and the view to draw. */
export interface HandedJob {
  job: TraceJob;
  jobs: TraceJobSummary[];
  view: AnalysisView;
}

export const READY = 'flow-tower:analysis-ready';
export const JOB = 'flow-tower:analysis-job';
const WAIT_FOR_TAB_MS = 60_000;
const WAIT_FOR_OPENER_MS = 10_000;
const NO_OPENER = 'This page opens from the PDF button of Analysis.';

interface Incoming {
  source: unknown;
  origin: string;
  data: unknown;
}

/** Whether a message is one a handover takes: sent by `sender`, from `origin`, of type `type`. */
export function isFrom(event: Incoming, sender: unknown, origin: string, type: string): boolean {
  const { data } = event;
  return event.source === sender && event.origin === origin && typeof data === 'object' && data !== null && 'type' in data && data.type === type;
}

/** Opens the printed Analysis of a job that lives only in this page, and sends the job once that tab says it is ready. */
export function openWithJob(job: TraceJob, jobs: TraceJobSummary[], view: AnalysisView): boolean {
  const tab = window.open('/?analysis=file&print=1', '_blank');
  if (!tab) return false;
  const timer = setTimeout(stop, WAIT_FOR_TAB_MS);
  const onMessage = (event: MessageEvent) => {
    if (!isFrom(event, tab, location.origin, READY)) return;
    tab.postMessage({ type: JOB, job, jobs, view }, location.origin);
    stop();
  };
  window.addEventListener('message', onMessage);
  function stop() {
    clearTimeout(timer);
    window.removeEventListener('message', onMessage);
  }
  return true;
}

/** The print tab's side of the handover: tells its opener it is ready and resolves with the job the opener sends. */
export function receiveJob(): Promise<HandedJob> {
  const opener: Window | null = window.opener;
  if (!opener) return Promise.reject(new Error(NO_OPENER));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      stop();
      reject(new Error(NO_OPENER));
    }, WAIT_FOR_OPENER_MS);
    window.addEventListener('message', onMessage);
    opener.postMessage({ type: READY }, location.origin);
    function onMessage(event: MessageEvent) {
      if (!isFrom(event, opener, location.origin, JOB)) return;
      stop();
      resolve(event.data as HandedJob);
    }
    function stop() {
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
    }
  });
}
