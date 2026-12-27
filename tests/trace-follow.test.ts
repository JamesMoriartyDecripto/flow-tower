import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TraceEvent, TraceJob, TraceRun } from '../src/core/trace';
import { wheelRange } from '../src/app/trace/laneHands';
import { runTraceAction } from '../src/app/trace/keys';
import { rangeAsked, useTrace } from '../src/app/trace/store';

const MIN = 60e3;

function run(agent: string): TraceRun {
  return { agent, calls: 1, rebuilt: false, inputs: [], steps: [], files: [], findings: [] };
}

function event(id: string, phase: number, start: number, end: number): TraceEvent {
  return { id, phase, who: 'model', kind: 'run', title: id, start, end, failed: false, run: run('coder') };
}

// Two phases: a plan at 0..2 min and a review at 20..22 min.
const job: TraceJob = {
  id: 'job-1',
  source: 'squad',
  phases: [
    { name: 'Plan', kind: 'plan', events: [event('p1', 0, 0, 2 * MIN)] },
    { name: 'Review', kind: 'review', events: [event('r1', 1, 20 * MIN, 22 * MIN)] },
  ],
};

let frames: FrameRequestCallback[] = [];

function runFrame() {
  const queued = frames;
  frames = [];
  queued.forEach((cb) => cb(0));
}

beforeEach(() => {
  vi.useFakeTimers();
  frames = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frames.push(cb);
    return frames.length;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    frames = [];
  });
  useTrace.setState(useTrace.getInitialState(), true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('trace store: a gesture moves the range once per frame', () => {
  it('applies ten moves in one frame as one change, to the last range', () => {
    const seen: number[] = [];
    useTrace.subscribe((s, p) => {
      if (s.range !== p.range) seen.push(s.range[0]);
    });
    for (let i = 1; i <= 10; i++) useTrace.getState().moveRange(i * 0.01, 0.5 + i * 0.01);
    expect(useTrace.getState().range).toEqual([0, 1]);
    runFrame();
    expect(seen).toEqual([0.1]);
    expect(useTrace.getState().range).toEqual([0.1, 0.6]);
  });

  it('sets settled once, 120 ms after the last move', () => {
    useTrace.getState().moveRange(0.1, 0.6);
    vi.advanceTimersByTime(100);
    useTrace.getState().moveRange(0.2, 0.7);
    vi.advanceTimersByTime(119);
    expect(useTrace.getState().settled).toEqual([0, 1]);
    vi.advanceTimersByTime(1);
    expect(useTrace.getState().settled).toEqual([0.2, 0.7]);
  });

  it('lets a showPhase made right after a move win', () => {
    useTrace.setState({ job });
    useTrace.getState().moveRange(0.1, 0.6);
    useTrace.getState().showPhase(1, false);
    runFrame();
    vi.advanceTimersByTime(200);
    expect(useTrace.getState().phase).toBe(1);
    expect(useTrace.getState().range[0]).toBeGreaterThan(0.1);
    expect(useTrace.getState().settled).toEqual(useTrace.getState().range);
  });

  it('lets opening another job right after a move win', () => {
    useTrace.getState().moveRange(0.1, 0.6);
    useTrace.setState({ job: { ...job, id: 'job-2' } });
    runFrame();
    vi.advanceTimersByTime(200);
    expect(useTrace.getState().range).toEqual([0, 1]);
    expect(useTrace.getState().settled).toEqual([0, 1]);
  });

  it('reports the range asked for while a frame waits', () => {
    useTrace.getState().moveRange(0.1, 0.6);
    expect(rangeAsked()).toEqual([0.1, 0.6]);
    expect(useTrace.getState().range).toEqual([0, 1]);
    runFrame();
    expect(rangeAsked()).toEqual([0.1, 0.6]);
  });

  it('sets range and settled at once with setRange', () => {
    useTrace.getState().setRange([0.2, 0.4]);
    expect(useTrace.getState().range).toEqual([0.2, 0.4]);
    expect(useTrace.getState().settled).toEqual([0.2, 0.4]);
  });

  it('moves the range ten wheel steps when each step starts from rangeAsked in one frame', () => {
    const box = { left: 0, top: 0, width: 100, height: 10 } as DOMRect;
    useTrace.setState({ range: [0.1, 0.3] });
    const wheel = { deltaX: 0, deltaY: 80, shiftKey: true, ctrlKey: false, clientX: 0 } as WheelEvent;
    for (let i = 0; i < 10; i++) {
      const next = wheelRange(wheel, rangeAsked(), box, false);
      if (next) useTrace.getState().moveRange(...next);
    }
    runFrame();
    const [a, b] = useTrace.getState().range;
    expect(a).toBeCloseTo(0.3);
    expect(b).toBeCloseTo(0.5);
  });
});

describe('Esc from a phase', () => {
  it('resets the range and the settled range to the whole job', () => {
    useTrace.setState({ job, phase: 0, range: [0, 0.1], settled: [0, 0.1] });
    runTraceAction('back');
    expect(useTrace.getState().range).toEqual([0, 1]);
    expect(useTrace.getState().settled).toEqual([0, 1]);
  });
});
