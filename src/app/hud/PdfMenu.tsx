import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { STATIC } from '../staticData';
import { useStore } from '../store';
import { useDialogFocus } from './dialog';
import { fileNameOf, jobAfter, pdfQuery, type PdfJob, type PdfLevel } from './pdfDownload';

/** Open flag of the PDF menu: the PDF button and the D key both open it. */
export const usePdfMenu = create<{ open: boolean; show(open: boolean): void }>()((set) => ({
  open: false,
  show: (open) => set({ open }),
}));

const LEVELS: [1 | 2 | 3, string][] = [
  [1, 'Images — one page per layer'],
  [2, 'Overview — tables of layers and nodes'],
  [3, 'Full documentation — every node, nested towers'],
];

/** The library entry: shown only when the workspace has more than one project, since one project is no library. */
const LIBRARY_ENTRY = 'Library — every project, overview level';
const IDLE: PdfJob = { kind: 'idle' };

/** Picks the level of the document; it always covers the root project, not the sub-tower on screen. */
export function PdfMenu() {
  const open = usePdfMenu((s) => s.open);
  const root = useStore((s) => s.stack[0]);
  const projectCount = useStore((s) => s.workspace?.projects.length ?? 0);
  const [job, setJob] = useState<PdfJob>(IDLE);
  const [, rerender] = useState(0);
  const abort = useRef<AbortController | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  useDialogFocus(panel, open, '.pdf-menu-list button');
  useEffect(() => {
    if (!open) {
      abort.current?.abort();
      setJob(IDLE);
    }
  }, [open]);
  useEffect(() => {
    if (job.kind !== 'printing') return;
    const tick = setInterval(() => rerender((n) => n + 1), 1000);
    return () => clearInterval(tick);
  }, [job.kind]);
  if (!open || !root) return null;
  const close = () => usePdfMenu.getState().show(false);
  const cancel = () => {
    abort.current?.abort();
    setJob(IDLE);
  };
  // A new tab, so the 3D view stays where it is; noopener keeps the document page isolated.
  const openPrintView = (level: PdfLevel) => {
    // print=1 makes the document page open the print dialog once it is ready.
    window.open(`${location.pathname}${pdfQuery(root, level, true)}`, '_blank', 'noopener');
    close();
  };
  const download = async (level: PdfLevel) => {
    const ctl = new AbortController();
    abort.current = ctl;
    setJob({ kind: 'printing', level, startedAt: Date.now() });
    try {
      const res = await fetch(`/api/pdf${pdfQuery(root, level, false)}`, { signal: ctl.signal });
      if (res.ok) {
        const url = URL.createObjectURL(await res.blob());
        const a = document.createElement('a');
        a.href = url;
        a.download = fileNameOf(res.headers.get('Content-Disposition'), `${level}.pdf`);
        a.style.display = 'none';
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 40_000);
        close();
        return;
      }
      const body = await res.json().catch(() => undefined);
      if (!ctl.signal.aborted) setJob(jobAfter(level, res.status, body));
    } catch {
      if (!ctl.signal.aborted) setJob(jobAfter(level, 0, undefined));
    }
  };
  const busy = job.kind === 'printing';
  const status = job.kind === 'idle' ? '' : job.kind === 'printing'
    ? `Printing the PDF… ${Math.floor((Date.now() - job.startedAt) / 1000)} s`
    : job.message;
  const levelRow = (level: PdfLevel, label: string) => {
    const failed = job.kind === 'fallback' || job.kind === 'failed';
    return (
      <div key={level} style={{ display: 'contents' }}>
        <button className="btn" style={{ textAlign: 'left' }} title={STATIC ? 'Open the print view' : 'Download the PDF'} disabled={busy} onClick={() => (STATIC ? openPrintView(level) : download(level))}>{label}</button>
        <button className={failed && job.level === level ? 'btn primary' : 'btn'} style={{ fontSize: '0.85em' }} onClick={() => openPrintView(level)}>Print view</button>
      </div>
    );
  };
  return (
    <div className="overlay" onClick={close}>
      <div className="panel shortcuts" ref={panel} role="dialog" aria-modal="true" aria-label="Documentation as PDF" tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="panel-scroll">
          <header>
            <div className="title">Documentation as PDF</div>
            <button className="close" onClick={close} title="Close (Esc or D)">✕</button>
          </header>
          <div className="pdf-menu-list" style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 6 }}>
            {LEVELS.map(([level, label]) => levelRow(level, label))}
            {projectCount > 1 && levelRow(4, LIBRARY_ENTRY)}
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span role="status">{status}</span>
            {busy && <button className="btn" onClick={cancel}>Cancel</button>}
          </div>
        </div>
      </div>
    </div>
  );
}
