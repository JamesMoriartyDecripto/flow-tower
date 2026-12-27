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

export function savedLine({ from, made }: OpenedJob): string {
  const day = new Date(made).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return from ? `From ${from}, saved ${day}` : `Saved ${day}`;
}
