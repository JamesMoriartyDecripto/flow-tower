import { create } from 'zustand';
import type { TraceJob } from '../../core/trace';
import type { TraceJobSummary } from '../../server/trace-db.ts';
import { withOpened, type OpenedJob } from './opened';
import { axisOf, focusedEvents, shownEvents } from './selectors';
import { eventsOf, isProblem, phaseSpans, trackOf, tracksOf, type Metric } from './view';

export type Space = 'tower' | 'trace' | 'analysis';

/** Which job to open: the source, and the project and job of the run (null when the run has none). */
export interface JobKey {
  source: string;
  project: string | null;
  job: string | null;
}

interface View {
  /** Shares of the axis, from 0 to 1: the part of the job on screen. */
  range: [number, number];
  phase?: number;
  event?: string;
  hidden: Set<string>;
  picked: Set<string>;
  query: string;
  /** Playhead as a share of the axis; 1 means no playhead. */
  head: number;
}

interface TraceState extends View {
  space: Space;
  jobs: TraceJobSummary[];
  opened: OpenedJob[];
  job?: TraceJob;
  status: 'idle' | 'loading' | 'error';
  compress: boolean;
  metric: Metric;
  playing: boolean;
  speed: number;

  refresh(): Promise<TraceJobSummary[]>;
  open(key: JobKey): Promise<void>;
  openFile(file: OpenedJob): void;
  showOpened(entry: OpenedJob): void;
  removeOpened(job: TraceJob): void;
  goTo(space: Space): Promise<void>;
  setRange(range: [number, number]): void;
  showWhole(): void;
  showPhase(index: number, extend: boolean): void;
  openEvent(id: string): void;
  step(direction: 1 | -1): void;
  nextProblem(): void;
  toggleTrack(track: string, only: boolean): void;
  pick(ids: string[], add: boolean): void;
  search(query: string): void;
  reset(): void;
}

/** A range is never narrower than this share of the axis, so one event stays clickable. */
const MIN_SPAN = 0.004;

const DEFAULTS = { compress: true, metric: 'actions' as Metric, playing: false, speed: 1 };

function viewDefaults(): View {
  return { range: [0, 1], phase: undefined, event: undefined, hidden: new Set(), picked: new Set(), query: '', head: 1 };
}

function clampRange(a: number, b: number): [number, number] {
  const lo = Math.min(Math.max(Math.min(a, b), 0), 1 - MIN_SPAN);
  const hi = Math.min(Math.max(a, b), 1);
  return [lo, Math.max(hi, lo + MIN_SPAN)];
}

/** A failed request, a refusal and a body that is not JSON all answer undefined: the list is then empty. */
async function getJson<T>(url: string): Promise<T | undefined> {
  try {
    const res = await fetch(url);
    return res.ok ? ((await res.json()) as T) : undefined;
  } catch {
    return undefined;
  }
}

function jobUrl({ source, project, job }: JobKey): string {
  const query = new URLSearchParams({ source });
  if (project !== null) query.set('project', project);
  if (job !== null) query.set('job', job);
  return `/api/traces/job?${query}`;
}

// The newest open request: an answer to an older one is dropped, so a slow load cannot replace a newer job.
let latestOpen = 0;

export const useTrace = create<TraceState>()((set, get) => ({
  space: 'tower',
  jobs: [],
  opened: [],
  status: 'idle',
  ...DEFAULTS,
  ...viewDefaults(),

  async refresh() {
    const jobs = (await getJson<{ jobs: TraceJobSummary[] }>('/api/traces'))?.jobs ?? [];
    set({ jobs });
    return jobs;
  },

  async open(key) {
    const token = ++latestOpen;
    set({ status: 'loading' });
    const job = await getJson<TraceJob>(jobUrl(key));
    if (token !== latestOpen) return;
    set({ ...viewDefaults(), job, status: job ? 'idle' : 'error', playing: false });
  },

  openFile(file) {
    latestOpen++;
    set({ opened: withOpened(get().opened, file), ...viewDefaults(), job: file.job, status: 'idle', playing: false });
  },

  showOpened(entry) {
    latestOpen++;
    set({ ...viewDefaults(), job: entry.job, status: 'idle', playing: false });
  },

  removeOpened(job) {
    const opened = get().opened.filter((o) => o.job !== job);
    set({ opened });
    if (get().job !== job) return;
    const nothingLeft = opened.length === 0 && get().jobs.length === 0;
    set({ ...viewDefaults(), job: undefined, status: 'idle', ...(nothingLeft && { space: 'tower' }) });
  },

  async goTo(space) {
    set({ space });
    if (space === 'tower' || get().job) return;
    const token = latestOpen;
    const jobs = get().jobs.length ? get().jobs : await get().refresh();
    // The list is newest first. A file opened or a job opened while the list loaded wins.
    if (jobs[0] && !get().job && token === latestOpen) await get().open(jobs[0]);
  },

  setRange: ([a, b]) => set({ range: clampRange(a, b) }),

  showWhole: () => set({ ...viewDefaults(), playing: false }),

  showPhase(index, extend) {
    const { job, compress, range } = get();
    const span = job && phaseSpans(job, axisOf(job, compress))[index];
    if (!span) return;
    const [from, to] = extend ? [Math.min(range[0], span.from), Math.max(range[1], span.to)] : [span.from, span.to];
    set({ phase: index, event: undefined, range: clampRange(from, to) });
  },

  openEvent(id) {
    const { job, compress, range, head, hidden, phase } = get();
    const event = job && eventsOf(job).find((e) => e.id === id);
    if (!job || !event) return;
    const time = axisOf(job, compress);
    const from = time.x(event.start);
    const to = time.x(event.end);
    const track = trackOf(event);
    const inside = from >= range[0] && to <= range[1];
    set({
      event: id,
      phase: phase === event.phase ? phase : undefined,
      hidden: hidden.has(track) ? new Set([...hidden].filter((t) => t !== track)) : hidden,
      range: inside ? range : clampRange(Math.min(range[0], from), Math.max(range[1], to)),
      head: head === 1 ? head : to,
    });
  },

  step(direction) {
    const { job, compress, range, hidden, picked, query, event } = get();
    if (!job) return;
    const focused = focusedEvents(shownEvents(job, compress, range, hidden), picked, query);
    const at = focused.findIndex((e) => e.id === event);
    const last = focused.length - 1;
    const target = at < 0 ? (direction > 0 ? 0 : last) : Math.min(Math.max(at + direction, 0), last);
    const next = focused[target];
    if (next && next.id !== event) get().openEvent(next.id);
  },

  nextProblem() {
    const { job, event } = get();
    if (!job) return;
    const events = eventsOf(job);
    const at = events.findIndex((e) => e.id === event);
    const next = events.slice(at + 1).find(isProblem) ?? events.find(isProblem);
    if (next) get().openEvent(next.id);
  },

  toggleTrack(track, only) {
    const { job, hidden } = get();
    if (only) {
      set({ hidden: new Set(tracksOf(job ? eventsOf(job) : []).filter((t) => t !== track)) });
      return;
    }
    set({ hidden: hidden.has(track) ? new Set([...hidden].filter((t) => t !== track)) : new Set([...hidden, track]) });
  },

  pick: (ids, add) => set({ picked: new Set(add ? [...get().picked, ...ids] : ids) }),

  search: (query) => set({ query }),

  reset: () => set({ ...DEFAULTS, ...viewDefaults() }),
}));
