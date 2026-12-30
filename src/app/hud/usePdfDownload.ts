import { useCallback, useEffect, useRef, useState } from 'react';
import { download } from '../trace/save';
import { fileNameOf, jobAfter, type PdfJob } from './pdfDownload';

const IDLE: PdfJob<never> = { kind: 'idle' };

/** Asks `/api/pdf` for a document, saves it, and keeps the job the answer leaves; unmounting aborts the request. */
export function usePdfDownload<T>() {
  const [job, setJob] = useState<PdfJob<T>>(IDLE);
  const [, rerender] = useState(0);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (job.kind !== 'printing') return;
    const tick = setInterval(() => rerender((n) => n + 1), 1000);
    return () => clearInterval(tick);
  }, [job.kind]);

  const cancel = useCallback(() => {
    abort.current?.abort();
    setJob(IDLE);
  }, []);

  const run = async (target: T, query: string, fallbackName: string): Promise<boolean> => {
    const ctl = new AbortController();
    abort.current = ctl;
    setJob({ kind: 'printing', target, startedAt: Date.now() });
    try {
      const res = await fetch(`/api/pdf${query}`, { signal: ctl.signal });
      if (res.ok) {
        download(fileNameOf(res.headers.get('Content-Disposition'), fallbackName), await res.blob(), 'application/pdf');
        setJob(IDLE);
        return true;
      }
      const body = await res.json().catch(() => undefined);
      if (!ctl.signal.aborted) setJob(jobAfter(target, res.status, body));
    } catch {
      if (!ctl.signal.aborted) setJob(jobAfter(target, 0, undefined));
    }
    return false;
  };

  const busy = job.kind === 'printing';
  const status = job.kind === 'idle' ? '' : job.kind === 'printing'
    ? `Printing the PDF… ${Math.floor((Date.now() - job.startedAt) / 1000)} s`
    : job.message;
  return { job, status, busy, download: run, cancel };
}
