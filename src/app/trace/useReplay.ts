import { useEffect } from 'react';
import { replayMs } from './clip';
import { linesOf } from './feedLinesOf';
import { nextError, type FeedLine } from './feedModel';
import { headAfter } from './replay';
import { axisOf } from './selectors';
import { clipIds, clipSpans, useTrace } from './store';
import { eventsOf } from './view';

/** Reduced motion steps one event per tick, at speed 1. */
const STEP_MS = 1000;

type ReplayState = ReturnType<typeof useTrace.getState>;

/** One frame of the smooth replay: the head moves across the clip's spans and stops at the end of the last one. */
export function tickOf(state: ReplayState, elapsedMs: number, speed: number): { head: number; playing: boolean } {
  const spans = clipSpans(state);
  const head = headAfter(state.head, spans, elapsedMs, speed, { ms: replayMs(clipIds(state).length), from: state.from });
  const end = spans.at(-1)?.[1] ?? head;
  return { head, playing: head < end };
}

/** One smooth frame: moves the head, or opens the first error it crosses when the replay stops at errors. */
export function advanceReplay(lines: FeedLine[], elapsedMs: number, speed: number): void {
  const state = useTrace.getState();
  const next = tickOf(state, elapsedMs, speed);
  const { job } = state;
  if (job && state.stopAtErrors) {
    const time = axisOf(job);
    const error = nextError(lines, time.t(state.head ?? state.range[0]), time.t(next.head));
    if (error) {
      state.openCall(error.event, error.step, time.x(error.at));
      return;
    }
  }
  useTrace.setState({ head: next.head, playing: next.playing });
}

/** The clip's events in the order of their start. */
function clipOrder(state: ReplayState): string[] {
  const { job } = state;
  if (!job) return [];
  const ids = new Set(clipIds(state));
  return eventsOf(job)
    .filter((event) => ids.has(event.id))
    .sort((p, q) => p.start - q.start)
    .map((event) => event.id);
}

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** One reduced-motion tick: opens the next event of the clip, or stops replay after the last one. */
export function stepReplay(): void {
  const state = useTrace.getState();
  const order = clipOrder(state);
  if (order.length === 0) {
    const { event, step } = state;
    step(1, true);
    if (useTrace.getState().event === event) useTrace.setState({ playing: false });
    return;
  }
  const at = state.event === undefined ? -1 : order.indexOf(state.event);
  const next = order[at + 1];
  if (next === undefined) useTrace.setState({ playing: false });
  else state.openEvent(next, true);
}

/** Moves the playhead while replay is on: smoothly across the range, or event by event when reduced. */
export function useReplay(playing: boolean, speed: number) {
  useEffect(() => {
    if (!playing) return;
    if (reducedMotion()) {
      const id = window.setInterval(stepReplay, STEP_MS / speed);
      return () => window.clearInterval(id);
    }
    let last = performance.now();
    let frame = 0;
    const lines = linesOf(useTrace.getState());
    const tick = (now: number) => {
      advanceReplay(lines, now - last, speed);
      last = now;
      if (useTrace.getState().playing) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed]);
}
