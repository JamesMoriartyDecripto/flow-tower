/** The sizes of the trace frames, as shares of the window so they follow the monitor. */
export interface Shares {
  /** Width of the details panel, as a share of the window width. */
  details: number;
  /** Height of the time bar, as a share of the window height. */
  time: number;
}

export interface Viewport {
  w: number;
  h: number;
}

const LIMIT = {
  details: { minPx: 200, maxShare: 0.5, usual: 0.22 },
  time: { minPx: 122, maxShare: 0.6, usual: 0.38 },
};

export const DEFAULT_SHARES: Shares = { details: LIMIT.details.usual, time: LIMIT.time.usual };

export const within = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

import { create } from 'zustand';

export type Frame = 'details' | 'time';

const KEY = 'flow-tower:trace-frames';

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The shares saved as text; anything that is not two finite numbers gives the usual shares. */
export function sharesFrom(text: string | null): Shares {
  if (text === null) return DEFAULT_SHARES;
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return DEFAULT_SHARES; }
  const data = (parsed ?? {}) as Partial<Shares>;
  return isFiniteNumber(data.details) && isFiniteNumber(data.time)
    ? { details: data.details, time: data.time }
    : DEFAULT_SHARES;
}

function loadShares(): Shares {
  try { return sharesFrom(localStorage.getItem(KEY)); } catch { return DEFAULT_SHARES; }
}

interface FramesState {
  /** A shrunk frame is an icon in its corner; the space it had is given to the tower view. */
  shrunk: Record<Frame, boolean>;
  setShrunk(frame: Frame, on: boolean): void;
  /** Shrinks both frames, or restores both when both are already shrunk. */
  toggleBoth(): void;
  shares: Shares;
  /** Sets one frame's share and saves both shares in this browser. */
  setShare(frame: Frame, share: number): void;
}

export const useFrames = create<FramesState>()((set, get) => ({
  shrunk: { details: false, time: false },
  setShrunk: (frame, on) => set((s) => ({ shrunk: { ...s.shrunk, [frame]: on } })),
  toggleBoth: () => set((s) => {
    const on = !(s.shrunk.details && s.shrunk.time);
    return { shrunk: { details: on, time: on } };
  }),
  shares: loadShares(),
  setShare(frame, share) {
    const shares = { ...get().shares, [frame]: share };
    set({ shares });
    try { localStorage.setItem(KEY, JSON.stringify(shares)); } catch { /* not persisted */ }
  },
}));

/** The shares to use in this window: each kept between its smallest size in pixels and its largest share. */
export function framesOf(view: Viewport, shares: Shares): Shares {
  return {
    details: within(shares.details, LIMIT.details.minPx / view.w, LIMIT.details.maxShare),
    time: within(shares.time, LIMIT.time.minPx / view.h, LIMIT.time.maxShare),
  };
}

/** The smallest and the largest size of each frame, in pixels of this window. */
export function frameBounds(view: Viewport) {
  return {
    details: [LIMIT.details.minPx, LIMIT.details.maxShare * view.w] as const,
    time: [LIMIT.time.minPx, LIMIT.time.maxShare * view.h] as const,
  };
}

/** The CSS variables that size the frames from their shares, never below the smallest size. */
export function frameVars(shares: Shares): Record<string, string> {
  return {
    '--frame-details': `max(${LIMIT.details.minPx}px, calc(${shares.details * 100} * var(--vw)))`,
    '--frame-time': `max(${LIMIT.time.minPx}px, calc(${shares.time * 100} * var(--vh)))`,
  };
}
