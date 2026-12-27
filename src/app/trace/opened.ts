import type { TraceJob } from '../../core/trace';

/** A job read from a timeline file, kept in memory until the page closes, with the texts the file carries by hash. */
export interface OpenedJob {
  job: TraceJob;
  from: string;
  made: number;
  texts: Record<string, string>;
}

/** The file's job replaces an opened job with the same id, so opening one file twice keeps one. */
export function withOpened(list: OpenedJob[], entry: OpenedJob): OpenedJob[] {
  return [...list.filter((o) => o.job.id !== entry.job.id), entry];
}

export function openedOf(list: OpenedJob[], job: TraceJob | undefined): OpenedJob | undefined {
  return list.find((o) => o.job === job);
}

/** What the panel of a job opened alone says about its file: who sent it, and the tower it names. */
export function aloneLine({ job, from }: OpenedJob): string {
  if (!job.tower) return 'This file does not name its tower.';
  return from
    ? `Imported from ${from}. Its tower, ${job.tower}, is not on this machine.`
    : `Imported. Its tower, ${job.tower}, is not on this machine.`;
}

export function savedLine({ from, made }: OpenedJob): string {
  const day = new Date(made).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return from ? `From ${from}, saved ${day}` : `Saved ${day}`;
}
