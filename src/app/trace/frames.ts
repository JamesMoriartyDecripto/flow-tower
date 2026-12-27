/** The sizes of the trace frames, as shares of the window so they follow the monitor. */
export interface Shares {
  /** Width of the details panel, as a share of the window width. */
  details: number;
  /** Height of the time bar, as a share of the window height. */
  time: number;
  /** Width of the replay feed, as a share of the window width. */
  feed: number;
}

export interface Viewport {
  w: number;
  h: number;
}

const LIMIT = {
  details: { minPx: 200, maxShare: 0.5, usual: 0.22 },
  time: { minPx: 122, maxShare: 0.6, usual: 0.38 },
  feed: { minPx: 240, maxShare: 0.4, usual: 0.24 },
};

export const DEFAULT_SHARES: Shares = { details: LIMIT.details.usual, time: LIMIT.time.usual, feed: LIMIT.feed.usual };

export const within = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

import { create } from 'zustand';

export type Frame = 'details' | 'time' | 'feed';

const FRAMES: Frame[] = ['details', 'time', 'feed'];

const KEY = 'flow-tower:trace-frames';

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The shares saved as text; anything that is not two finite numbers gives the usual shares. */
export function sharesFrom(text: string | null): Shares {
  if (text === null) return DEFAULT_SHARES;
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return DEFAULT_SHARES; }
  const data = (parsed ?? {}) as Partial<Shares>;
  return isFiniteNumber(data.details) && isFiniteNumber(data.time)
    ? { details: data.details, time: data.time, feed: isFiniteNumber(data.feed) ? data.feed : DEFAULT_SHARES.feed }
    : DEFAULT_SHARES;
}

function loadShares(): Shares {
  try { return sharesFrom(localStorage.getItem(KEY)); } catch { return DEFAULT_SHARES; }
}

interface FramesState {
  /** A shrunk frame is an icon in its corner; the space it had is given to the tower view. */
  shrunk: Record<Frame, boolean>;
  /** Whether the window is compact; going compact shrinks the details. */
  compact: boolean;
  setCompact(on: boolean): void;
  /** Sets one frame's shrink state; in a compact window, opening a frame shrinks the other one. */
  setShrunk(frame: Frame, on: boolean): void;
  /** Shrinks both frames, or restores both when both are already shrunk. */
  toggleBoth(): void;
  shares: Shares;
  /** Sets one frame's share and saves both shares in this browser. */
  setShare(frame: Frame, share: number): void;
}

export const useFrames = create<FramesState>()((set, get) => ({
  shrunk: { details: false, time: false, feed: false },
  compact: false,
  setCompact: (on) => set((s) => ({ compact: on, shrunk: on ? { ...s.shrunk, details: true, feed: true } : s.shrunk })),
  setShrunk: (frame, on) => set((s) => {
    const shrunk = { ...s.shrunk, [frame]: on };
    if (s.compact && !on) for (const other of FRAMES) if (other !== frame) shrunk[other] = true;
    return { shrunk };
  }),
  toggleBoth: () => set((s) => {
    const on = !(s.shrunk.details && s.shrunk.time && s.shrunk.feed);
    return { shrunk: { details: on || s.compact, time: on, feed: on || s.compact } };
  }),
  shares: loadShares(),
  setShare(frame, share) {
    const shares = { ...get().shares, [frame]: share };
    set({ shares });
    try { localStorage.setItem(KEY, JSON.stringify(shares)); } catch { /* not persisted */ }
  },
}));

/** A window under 900px wide or 520px high is compact: the frames become sheets, one open at a time. */
export function compact(view: Viewport): boolean {
  return view.w < 900 || view.h < 520;
}

type Open = Partial<Record<Frame, boolean>>;

const SIDES_MAX = 0.8;

function bothSidesOpen(view: Viewport, shrunk: Open): boolean {
  return !compact(view) && !shrunk.details && !shrunk.feed;
}

/** The largest share of the window height the time bar may take: less in Analysis when the window is short. */
function timeMaxShare(view: Viewport, analysis: boolean): number {
  return analysis && view.h < 700 ? 0.3 : LIMIT.time.maxShare;
}

/** The shares to use in this window: each kept between its smallest size in pixels and its largest share. */
export function framesOf(view: Viewport, shares: Shares, shrunk: Open = {}, analysis = false): Shares {
  const base = {
    details: within(shares.details, LIMIT.details.minPx / view.w, LIMIT.details.maxShare),
    time: within(shares.time, LIMIT.time.minPx / view.h, timeMaxShare(view, analysis)),
    feed: within(shares.feed, LIMIT.feed.minPx / view.w, LIMIT.feed.maxShare),
  };
  if (!bothSidesOpen(view, shrunk)) return base;
  const feed = within(base.feed, LIMIT.feed.minPx / view.w, SIDES_MAX - base.details);
  return { ...base, feed, details: within(base.details, LIMIT.details.minPx / view.w, SIDES_MAX - feed) };
}

/** The smallest and the largest size of each frame, in pixels of this window, given the shares now in use. */
export function frameBounds(view: Viewport, sized: Shares, shrunk: Open = {}, analysis = false) {
  const sides = bothSidesOpen(view, shrunk);
  return {
    details: [LIMIT.details.minPx, Math.min(LIMIT.details.maxShare, sides ? SIDES_MAX - sized.feed : Infinity) * view.w] as const,
    time: [LIMIT.time.minPx, timeMaxShare(view, analysis) * view.h] as const,
    feed: [LIMIT.feed.minPx, Math.min(LIMIT.feed.maxShare, sides ? SIDES_MAX - sized.details : Infinity) * view.w] as const,
  };
}

/** The CSS variables that size the frames from their shares, never below the smallest size. */
export function frameVars(shares: Shares): Record<string, string> {
  return {
    '--frame-details': `max(${LIMIT.details.minPx}px, calc(${shares.details * 100} * var(--vw)))`,
    '--frame-time': `max(${LIMIT.time.minPx}px, calc(${shares.time * 100} * var(--vh)))`,
    '--frame-feed': `max(${LIMIT.feed.minPx}px, calc(${shares.feed * 100} * var(--vw)))`,
  };
}
