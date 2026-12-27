import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { TraceJob } from '../../core/trace';
import { MESSAGE, packJob, textHashes, tooLarge, unpackJob } from '../../core/trace-file';
import { useDialogFocus } from '../hud/dialog';
import { openedOf } from './opened';
import { useTrace } from './store';
import { textsOf } from './texts';
import './share.css';

/** A job opened from a file keeps the texts that file carries; any other job asks the server for the texts its file holds. */
async function textsFor(job: TraceJob, full: boolean): Promise<Record<string, string>> {
  const opened = openedOf(useTrace.getState().opened, job);
  if (opened) return opened.texts;
  return textsOf(textHashes(job, full));
}

/** The bytes of a .tower file for a job: the job, the texts it refers to, and who saved it. */
export async function timelineBytes(job: TraceJob, full: boolean, from: string): Promise<Uint8Array> {
  const texts = await textsFor(job, full);
  return packJob(job, { texts, full, from, made: Date.now() });
}

function download(bytes: Uint8Array, name: string) {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 40_000);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'The timeline could not be read.';
}

/** Opens a .tower file in the trace space; resolves to the problem a person can read, or undefined when it opened. */
async function readTimeline(file: File): Promise<string | undefined> {
  if (tooLarge(file.size)) return MESSAGE.large;
  try {
    const opened = await unpackJob(new Uint8Array(await file.arrayBuffer()));
    const { space, openFile, goTo } = useTrace.getState();
    openFile(opened);
    await goTo(space === 'tower' ? 'trace' : space);
    return undefined;
  } catch (error) {
    return messageOf(error);
  }
}

function alertProblem(problem: string | undefined) {
  if (problem) window.alert(problem);
}

/** Asks for a .tower file and opens it; `onResult` gets the problem, or undefined once the file is open. */
export function pickTimelineFile(onResult: (problem: string | undefined) => void) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.tower';
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) void readTimeline(file).then(onResult);
  };
  input.click();
}

/** Opens a chosen .tower file in the trace space, from Settings. */
export function openTimelineFile() {
  pickTimelineFile(alertProblem);
}

/** A .tower file dropped anywhere on the page opens in whichever space is shown. */
export function useTimelineDrop() {
  useEffect(() => {
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      const file = [...(e.dataTransfer?.files ?? [])].find((f) => f.name.endsWith('.tower'));
      if (!file) return;
      e.preventDefault();
      void readTimeline(file).then(alertProblem);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, []);
}

/** Share button of the trace bar: saves the shown job as a .tower file, or opens one. */
export function Share() {
  const job = useTrace((s) => s.job);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState<'short' | 'full'>();
  const [problem, setProblem] = useState<string>();
  const panel = useRef<HTMLDivElement>(null);
  useDialogFocus(panel, open);
  const close = () => setOpen(false);

  const save = async (full: boolean) => {
    if (!job) return;
    setSaving(full ? 'full' : 'short');
    setProblem(undefined);
    try {
      const bytes = await timelineBytes(job, full, name.trim());
      download(bytes, `${(job.title ?? job.id).replace(/[^\w.-]+/g, '-')}.tower`);
      setSaving(undefined);
      close();
    } catch (error) {
      setProblem(messageOf(error));
      setSaving(undefined);
    }
  };

  const openFile = () => pickTimelineFile((result) => {
    if (result) setProblem(result);
    else close();
  });

  const dialog = (
    <div className="overlay" onClick={close}>
      <div className="panel share" ref={panel} role="dialog" aria-modal="true" aria-label="Share this timeline" tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') close();
        }}>
        <header>
          <div className="title">Share this timeline</div>
          <button className="close" onClick={close} title="Close (Esc)">✕</button>
        </header>
        <div style={{ display: 'grid', gap: 8 }}>
          <button className="btn" disabled={!job || saving !== undefined} onClick={() => void save(false)}>
            {saving === 'short' ? 'Saving…' : 'Save without prompts'}
          </button>
          <button className="btn" disabled={!job || saving !== undefined} onClick={() => void save(true)}>
            {saving === 'full' ? 'Saving…' : 'Save everything'}
          </button>
          <p className="dim">
            Everything holds prompts and source code. Known kinds of keys are taken out, but no filter knows them all.
          </p>
          <label>
            Your name (optional)
            <input type="text" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          {problem && <p className="share-problem" role="alert">{problem}</p>}
          <button className="btn" onClick={openFile}>Open a file</button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <button className="btn" onClick={() => setOpen(true)}>Share</button>
      {open && createPortal(dialog, document.body)}
    </>
  );
}
