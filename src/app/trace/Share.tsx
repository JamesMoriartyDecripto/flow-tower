import { useEffect, useRef, useState } from 'react';
import type { TraceJob } from '../../core/trace';
import { packJob, unpackJob } from '../../core/trace-file';
import { useDialogFocus } from '../hud/dialog';
import { openedOf } from './opened';
import { useTrace } from './store';
import { textOf } from './texts';

/** Every hash a value refers to: an object with a `hash` field is a reference to a text. */
function hashesIn(value: unknown): string[] {
  const found = new Set<string>();
  JSON.stringify(value, (_key, v: unknown) => {
    if (typeof v === 'object' && v !== null && 'hash' in v && typeof v.hash === 'string') found.add(v.hash);
    return v;
  });
  return [...found];
}

/** A job opened from a file keeps the texts that file carries; any other job asks the server for the texts it refers to. */
async function textsOf(job: TraceJob): Promise<Record<string, string>> {
  const opened = openedOf(useTrace.getState().opened, job);
  if (opened) return opened.texts;
  const hashes = hashesIn(job);
  const bodies = await Promise.all(hashes.map((hash) => textOf(hash)));
  return Object.fromEntries(hashes.flatMap((hash, i) => (bodies[i] === undefined ? [] : [[hash, bodies[i]]])));
}

/** The bytes of a .tower file for a job: the job, the texts it refers to, and who saved it. */
export async function timelineBytes(job: TraceJob, full: boolean, from: string): Promise<Uint8Array> {
  const texts = await textsOf(job);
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

async function readTimeline(file: File) {
  try {
    const opened = await unpackJob(new Uint8Array(await file.arrayBuffer()));
    const { space, openFile, goTo } = useTrace.getState();
    openFile(opened);
    await goTo(space === 'tower' ? 'trace' : space);
  } catch (error) {
    window.alert(messageOf(error));
  }
}

/** Opens a chosen .tower file in the trace space, from Settings. */
export function openTimelineFile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.tower';
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) void readTimeline(file);
  };
  input.click();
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
      void readTimeline(file);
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
  const panel = useRef<HTMLDivElement>(null);
  useDialogFocus(panel, open);
  if (!open) return <button className="btn" onClick={() => setOpen(true)}>Share</button>;
  const close = () => setOpen(false);

  const save = async (full: boolean) => {
    if (!job) return;
    try {
      const bytes = await timelineBytes(job, full, name.trim());
      download(bytes, `${(job.title ?? job.id).replace(/[^\w.-]+/g, '-')}.tower`);
    } catch (error) {
      window.alert(messageOf(error));
    }
  };

  return (
    <div className="overlay" onClick={close}>
      <div className="panel" ref={panel} role="dialog" aria-modal="true" aria-label="Share this timeline" tabIndex={-1}
        onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') close(); }}>
        <header>
          <div className="title">Share this timeline</div>
          <button className="close" onClick={close} title="Close (Esc)">✕</button>
        </header>
        <div style={{ display: 'grid', gap: 8 }}>
          <button className="btn" disabled={!job} onClick={() => void save(false)}>Save without prompts</button>
          <button className="btn" disabled={!job} onClick={() => void save(true)}>Save everything</button>
          <p className="dim">
            Everything holds prompts and source code. Known kinds of keys are taken out, but no filter knows them all.
          </p>
          <label>
            Your name (optional)
            <input type="text" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="btn" onClick={() => { close(); openTimelineFile(); }}>Open a file</button>
        </div>
      </div>
    </div>
  );
}
