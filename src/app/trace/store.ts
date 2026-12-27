import { create } from 'zustand';
import type { TraceJob } from '../../core/trace';
import type { TraceJobSummary } from '../../server/trace-db.ts';
import { MIN_SPAN as MIN_WIDTH } from './barDrag';
import { MIN_SPAN, spansIn, spansOf } from './clip';
import { withOpened, type OpenedJob } from './opened';
import { belongs, jobsFor, NO_SCOPE, type Scope } from './scope';
import type { Span } from './replay';
import { axisOf, focusedEvents, shownEvents } from './selectors';
import { eventsOf, isProblem, phaseSpans, trackOf, tracksOf } from './view';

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
  /** The range the slow panels show: it follows range once a gesture settles. */
  settled: [number, number];
  phase?: number;
  event?: string;
  /** Index in run.steps of the call on show, when the open event is a run and the call is one of its steps. */
  call?: number;
  hidden: Set<string>;
  picked: Set<string>;
  query: string;
  /** Playhead as a share of the axis; undefined at rest, so 1 is the end of the axis. */
  head?: number;
  from?: number;
  pinned?: string[];
}

interface TraceState extends View {
  space: Space;
  jobs: TraceJobSummary[];
  repos: Record<string, string>;
  scope?: Scope;
  opened: OpenedJob[];
  /** A file waiting for the scope of its tower to arrive. */
  pending?: OpenedJob;
  /** True when the open file is not in the scope on screen. */
  alone: boolean;
  job?: TraceJob;
  status: 'idle' | 'loading' | 'error';
  playing: boolean;
  speed: number;
  /** When on, a replay stops at each error it reaches and opens it. */
  stopAtErrors: boolean;

  refresh(): Promise<TraceJobSummary[]>;
  setScope(scope: Scope): void;
  open(key: JobKey): Promise<void>;
  openFile(file: OpenedJob, alone?: boolean): void;
  hold(file: OpenedJob): void;
  showOpened(entry: OpenedJob): void;
  removeOpened(job: TraceJob): void;
  goTo(space: Space): Promise<void>;
  setRange(range: [number, number]): void;
  moveRange(a: number, b: number): void;
  showWhole(): void;
  showPhase(index: number, extend: boolean): void;
  openEvent(id: string, keepClip?: boolean): void;
  openCall(id: string, call: number | undefined, share: number): void;
  setHead(share: number): void;
  clearHead(): void;
  step(direction: 1 | -1, keepClip?: boolean): void;
  nextProblem(): void;
  toggleTrack(track: string, only: boolean): void;
  pick(ids: string[], add: boolean): void;
  search(query: string): void;
}

const DEFAULTS = { playing: false, speed: 1, stopAtErrors: false };

function viewDefaults(): View {
  return { range: [0, 1], settled: [0, 1], phase: undefined, event: undefined, call: undefined, hidden: new Set(), picked: new Set(), query: '', head: undefined, from: undefined, pinned: undefined };
}

function clampRange(a: number, b: number): [number, number] {
  const lo = Math.min(Math.max(Math.min(a, b), 0), 1 - MIN_WIDTH);
  const hi = Math.min(Math.max(a, b), 1);
  return [lo, Math.max(hi, lo + MIN_WIDTH)];
}

function keptFrom(from: number | undefined, range: [number, number]): number | undefined {
  return from !== undefined && from >= range[0] && from <= range[1] ? from : undefined;
}

/** The events the selection means: the pinned ones, else the open event, else the picked ones. */
function selectedIds(state: TraceState): string[] {
  if (state.pinned) return state.pinned;
  if (state.event !== undefined) return [state.event];
  return [...state.picked];
}

/** The stretches of the range that the events `ids` cover. */
function coveredSpans(state: TraceState, ids: string[]): Span[] {
  return state.job && ids.length > 0 ? spansIn(spansOf(state.job, ids), state.range) : [];
}

/** The events the replay plays: none when no selected event is on screen, so the range plays. */
export function clipIds(state: TraceState): string[] {
  const ids = selectedIds(state);
  return coveredSpans(state, ids).length > 0 ? ids : [];
}

/** The stretches of the range the replay plays: the clip's events cut to the range, or the whole range when none is left. */
export function clipSpans(state: TraceState): Span[] {
  const spans = coveredSpans(state, selectedIds(state));
  return spans.length > 0 ? spans : [state.range];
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

const SETTLE_MS = 120;

interface Gesture {
  range: [number, number];
  frame?: number;
  settle?: ReturnType<typeof setTimeout>;
}

let gesture: Gesture | undefined;

function endGesture() {
  if (!gesture) return;
  cancelAnimationFrame(gesture.frame ?? 0);
  clearTimeout(gesture.settle);
  gesture = undefined;
}

/** The range the last gesture asked for while a frame waits; otherwise the range on screen. */
export function rangeAsked(): [number, number] {
  return gesture?.frame === undefined ? useTrace.getState().range : gesture.range;
}

export const useTrace = create<TraceState>()((set, get) => ({
  space: 'tower',
  jobs: [],
  repos: {},
  opened: [],
  alone: false,
  status: 'idle',
  ...DEFAULTS,
  ...viewDefaults(),

  async refresh() {
    const body = await getJson<{ jobs: TraceJobSummary[]; repos?: Record<string, string> }>('/api/traces');
    const jobs = body?.jobs ?? [];
    set({ jobs, repos: body?.repos ?? get().repos });
    return jobs;
  },

  setScope(scope) {
    const current = get().scope;
    const sameNames = current !== undefined && current.names.join('\n') === scope.names.join('\n');
    if (sameNames && !current.repo) {
      set({ scope });
      return;
    }
    if (sameNames && current.repo === scope.repo) return;
    latestOpen++;
    set({ scope, ...viewDefaults(), job: undefined, status: 'idle', playing: false, alone: false });
    const { pending } = get();
    if (!pending) return;
    set({ pending: undefined });
    if (!belongs(scope, pending.job.tower)) return;
    get().openFile(pending);
    set({ space: 'trace' });
  },

  async open(key) {
    const token = ++latestOpen;
    set({ status: 'loading' });
    const job = await getJson<TraceJob>(jobUrl(key));
    if (token !== latestOpen) return;
    set({ ...viewDefaults(), job, status: job ? 'idle' : 'error', playing: false, alone: false });
  },

  openFile(file, alone = false) {
    latestOpen++;
    set({ opened: withOpened(get().opened, file), ...viewDefaults(), job: file.job, status: 'idle', playing: false, alone });
  },

  hold(file) {
    set({ pending: file });
  },

  showOpened(entry) {
    latestOpen++;
    const alone = !belongs(get().scope ?? NO_SCOPE, entry.job.tower);
    set({ ...viewDefaults(), job: entry.job, status: 'idle', playing: false, alone });
  },

  removeOpened(job) {
    const opened = get().opened.filter((o) => o.job !== job);
    set({ opened });
    if (get().job !== job) return;
    const nothingLeft = opened.length === 0 && get().jobs.length === 0;
    set({ ...viewDefaults(), job: undefined, status: 'idle', ...(nothingLeft && { space: 'tower' }) });
  },

  async goTo(space) {
    if (space === 'tower' && get().alone) {
      set({ space, ...viewDefaults(), job: undefined, status: 'idle', playing: false, alone: false });
      return;
    }
    set({ space });
    if (space === 'tower' || get().job) return;
    const token = latestOpen;
    const jobs = get().jobs.length ? get().jobs : await get().refresh();
    // The list is newest first. A file opened or a job opened while the list loaded wins.
    const newest = jobsFor(jobs, get().scope ?? NO_SCOPE).own[0];
    if (newest && !get().job && token === latestOpen) await get().open(newest);
  },

  setRange: ([a, b]) => {
    const range = clampRange(a, b);
    set({ range, settled: range, from: keptFrom(get().from, range) });
  },

  moveRange(a, b) {
    const range = clampRange(a, b);
    const g = (gesture ??= { range });
    g.range = range;
    g.frame ??= requestAnimationFrame(() => {
      g.frame = undefined;
      set({ range: g.range });
    });
    clearTimeout(g.settle);
    g.settle = setTimeout(() => {
      endGesture();
      set({ range, settled: range, from: keptFrom(get().from, range) });
    }, SETTLE_MS);
  },

  showWhole: () => set({ ...viewDefaults(), playing: false }),

  showPhase(index, extend) {
    const { job, range } = get();
    const span = job && phaseSpans(job, axisOf(job))[index];
    if (!span) return;
    const [from, to] = extend ? [Math.min(range[0], span.from), Math.max(range[1], span.to)] : [span.from, span.to];
    const next = clampRange(from, to);
    set({ phase: index, event: undefined, call: undefined, range: next, settled: next, pinned: undefined, from: undefined, head: undefined });
  },

  openEvent(id, keepClip = false) {
    const state = get();
    const { job, range, head, hidden, phase } = state;
    const event = job && eventsOf(job).find((e) => e.id === id);
    if (!job || !event) return;
    const time = axisOf(job);
    const from = time.x(event.start);
    const to = time.x(event.end);
    const track = trackOf(event);
    const inside = from >= range[0] && to <= range[1];
    const next = inside ? range : clampRange(Math.min(range[0], from), Math.max(range[1], to));
    set({
      event: id,
      call: undefined,
      phase: phase === event.phase ? phase : undefined,
      hidden: hidden.has(track) ? new Set([...hidden].filter((t) => t !== track)) : hidden,
      range: next,
      settled: next,
      head: head === undefined || keepClip ? head : from,
      pinned: keepClip ? clipIds(state) : undefined,
      from: keepClip ? state.from : undefined,
    });
  },

  openCall(id, call, share) {
    const pinned = clipIds(get());
    set({ playing: false });
    get().setHead(share);
    get().openEvent(id, true);
    set({ call, pinned });
  },

  setHead(share) {
    const state = get();
    const [lo, hi] = state.range;
    const at = Math.min(Math.max(share, lo), hi - MIN_SPAN);
    const held = clipSpans(state).some(([a, b]) => at >= a && at < b);
    set({ head: at, from: at, ...(!held && { pinned: [] }) });
  },

  clearHead: () => set({ head: undefined, from: undefined }),

  step(direction, keepClip = false) {
    const { job, range, hidden, picked, query, event } = get();
    if (!job) return;
    const focused = focusedEvents(shownEvents(job, range, hidden), picked, query);
    const at = focused.findIndex((e) => e.id === event);
    const last = focused.length - 1;
    const target = at < 0 ? (direction > 0 ? 0 : last) : Math.min(Math.max(at + direction, 0), last);
    const next = focused[target];
    if (next && next.id !== event) get().openEvent(next.id, keepClip);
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

  pick(ids, add) {
    const picked = new Set(add ? [...get().picked, ...ids] : ids);
    set({ picked, pinned: undefined, from: undefined, head: undefined, call: undefined, ...(picked.size > 0 && { event: undefined }) });
  },

  search: (query) => set({ query }),
}));

function endsGesture(state: TraceState, prev: TraceState, gesture: Gesture): boolean {
  return state.job !== prev.job || (state.range !== prev.range && state.range !== gesture.range);
}

useTrace.subscribe((state, prev) => {
  if (gesture && endsGesture(state, prev, gesture)) endGesture();
});
