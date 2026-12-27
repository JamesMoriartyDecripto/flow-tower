import { panned, zoomed } from './barDrag';
import type { Visible } from './barModel';

export interface Sweep {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  add: boolean;
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** A share of the clip box under a pointer x, from 0 at its left edge to 1 at its right edge. */
export function shareAt(clientX: number, box: Pick<DOMRect, 'left' | 'width'>): number {
  return clamp01((clientX - box.left) / box.width);
}

/** The share of the axis under a pointer x: the clip box's edges are the ends of `range`, and outside them the ends hold. */
export function shareOnAxis(clientX: number, box: Pick<DOMRect, 'left' | 'width'>, range: Visible): number {
  const [a, b] = range;
  return a + shareAt(clientX, box) * (b - a);
}

/**
 * The range a wheel event asks for, or undefined when the wheel should scroll the lanes instead.
 * Shift or a sideways wheel pans; otherwise the wheel zooms at the pointer. When the lanes overflow
 * their scroller, a plain vertical wheel scrolls them and only Ctrl + wheel zooms.
 */
export function wheelRange(e: WheelEvent, range: Visible, box: DOMRect, overflows: boolean): Visible | undefined {
  const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
  if (!e.ctrlKey && !e.shiftKey && !sideways && overflows) return undefined;
  if (e.shiftKey || sideways) {
    const [a, b] = range;
    return panned(range, ((e.deltaX || e.deltaY) / 800) * (b - a));
  }
  return zoomed(range, shareAt(e.clientX, box), e.deltaY);
}

/** The picked ids after a Ctrl, Cmd or Shift click on `id`: with nothing picked, an open event counts as picked first. */
export function pickedWith(event: string | undefined, picked: ReadonlySet<string>, id: string): string[] {
  const base = picked.size === 0 && event !== undefined ? [event] : [...picked];
  return base.includes(id) ? base.filter((p) => p !== id) : [...base, id];
}

/** The rectangle a sweep covers, from its two corners in either order. */
export function sweepBox(s: Sweep): Box {
  return {
    left: Math.min(s.x0, s.x1),
    top: Math.min(s.y0, s.y1),
    width: Math.abs(s.x1 - s.x0),
    height: Math.abs(s.y1 - s.y0),
  };
}

/** The ids of the shown events whose boxes touch the rectangle. */
export function idsIn(root: Element | null, box: Box): string[] {
  const right = box.left + box.width;
  const bottom = box.top + box.height;
  return [...(root?.querySelectorAll<HTMLElement>('.lane:not(.off) button.ev') ?? [])].flatMap((n) => {
    const q = n.getBoundingClientRect();
    const touches = q.right >= box.left && q.left <= right && q.bottom >= box.top && q.top <= bottom;
    return touches && n.dataset.id ? [n.dataset.id] : [];
  });
}
