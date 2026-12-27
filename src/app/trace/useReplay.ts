import { useEffect } from 'react';
import { headAfter } from './replay';
import { useTrace } from './store';

/** Reduced motion steps one event per tick, at speed 1. */
const STEP_MS = 1000;

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Moves the playhead while replay is on: smoothly across the range, or event by event when reduced. */
export function useReplay(playing: boolean, speed: number) {
  useEffect(() => {
    if (!playing) return;
    if (reducedMotion()) {
      const id = window.setInterval(() => {
        const { event, step } = useTrace.getState();
        step(1);
        if (useTrace.getState().event === event) useTrace.setState({ playing: false });
      }, STEP_MS / speed);
      return () => window.clearInterval(id);
    }
    let last = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const { head, range } = useTrace.getState();
      const next = headAfter(head, [range], now - last, speed);
      last = now;
      const done = next >= range[1];
      useTrace.setState({ head: next, playing: !done });
      if (!done) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed]);
}
