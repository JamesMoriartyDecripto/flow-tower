import { useEffect } from 'react';
import type { TraceJob } from '../../core/trace';
import { filtersText, headAfter } from './replay';
import { useTrace } from './store';
import { eventsOf, isProblem } from './view';

const SPEEDS = [1, 2, 4, 0.5];
/** Reduced motion steps one event per tick, at speed 1. */
const STEP_MS = 1000;

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Moves the playhead while replay is on: smoothly across the range, or event by event when reduced. */
function useReplay(playing: boolean, speed: number) {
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
      const next = headAfter(head, range, now - last, speed);
      last = now;
      const done = next >= range[1];
      useTrace.setState({ head: next, playing: !done });
      if (!done) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed]);
}

/** The replay, step and search controls over the time bar, and the line naming the filters on. */
export function BarControls({ job }: { job: TraceJob }) {
  const { playing, speed, range, hidden, picked, query, step, nextProblem, search } = useTrace();
  useReplay(playing, speed);
  const problems = eventsOf(job).filter(isProblem).length;
  const filters = filtersText({ range, hidden, picked, query });
  const showWhole = () =>
    useTrace.setState({ range: [0, 1], hidden: new Set(), picked: new Set(), query: '', phase: undefined, playing: false });
  return (
    <div className="bar-controls">
      <button onClick={() => useTrace.setState({ playing: !playing })}>{playing ? 'Pause' : 'Replay'}</button>
      {SPEEDS.map((s) => (
        <button key={s} aria-pressed={speed === s} onClick={() => useTrace.setState({ speed: s })}>
          {s}×
        </button>
      ))}
      <button onClick={() => step(-1)}>Previous event</button>
      <button onClick={() => step(1)}>Next event</button>
      <button onClick={nextProblem}>Next problem ({problems})</button>
      <button disabled={filters.length === 0} onClick={showWhole}>
        Whole job
      </button>
      <input type="search" aria-label="Search events" value={query} onChange={(e) => search(e.target.value)} />
      <p className="bar-showing">Showing: {filters.join('; ') || 'everything'}</p>
    </div>
  );
}
