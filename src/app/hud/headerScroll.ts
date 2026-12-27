import { useCallback, useEffect, useRef } from 'react';

export interface WheelDelta {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  ctrlKey: boolean;
}

export interface Scroller {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
}

const TOLERANCE_PX = 1;
const PX_PER_LINE = 16;
const DOM_DELTA_LINE = 1;
const DOM_DELTA_PAGE = 2;

/**
 * The sideways shift a wheel asks the header for: a mostly vertical wheel moves it by its vertical
 * delta, kept inside what is left to scroll. Ctrl + wheel zooms, a mostly horizontal wheel is left to
 * the browser, and a header that does not overflow does not move.
 */
export function wheelShift(e: WheelDelta, el: Scroller): number {
  if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return 0;
  const toStart = 0 - el.scrollLeft;
  const toEnd = el.scrollWidth - el.clientWidth - el.scrollLeft;
  const deltaPx =
    e.deltaMode === DOM_DELTA_LINE ? e.deltaY * PX_PER_LINE
    : e.deltaMode === DOM_DELTA_PAGE ? e.deltaY * el.clientWidth
    : e.deltaY;
  return Math.min(Math.max(deltaPx, toStart), Math.max(toEnd, 0));
}

/** Which sides of a scroller hide content, ignoring less than a pixel of rounding. */
export function edges(el: Scroller): { left: boolean; right: boolean } {
  return {
    left: el.scrollLeft > TOLERANCE_PX,
    right: el.scrollWidth - el.clientWidth - el.scrollLeft > TOLERANCE_PX,
  };
}

/**
 * Wiring for the top bar's sideways scroll: wheel shift, fade classes on the header, and keeping the
 * current tower's name in view whenever the stack changes.
 */
export function useHeaderScroll(stack: readonly string[]) {
  const header = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLButtonElement>(null);

  const syncEdges = useCallback(() => {
    const el = scroller.current;
    if (!el || !header.current) return;
    const { left, right } = edges(el);
    header.current.classList.toggle('more-left', left);
    header.current.classList.toggle('more-right', right);
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const shift = wheelShift(e, el);
      if (shift === 0) return;
      e.preventDefault();
      el.scrollLeft += shift;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('scroll', syncEdges, { passive: true });
    let width = el.clientWidth;
    const resizeObserver = new ResizeObserver(() => {
      if (el.clientWidth !== width) {
        width = el.clientWidth;
        if (!el.contains(document.activeElement)) {
          current.current?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
        }
      }
      syncEdges();
    });
    resizeObserver.observe(el);
    const mutationObserver = new MutationObserver(syncEdges);
    mutationObserver.observe(el, { childList: true, subtree: true, characterData: true });
    syncEdges();
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('scroll', syncEdges);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [syncEdges]);

  useEffect(() => {
    current.current?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    syncEdges();
  }, [stack, syncEdges]);

  return { header, scroller, current };
}
