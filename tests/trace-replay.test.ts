import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceJob } from '../src/core/trace';
import { filtersText, headAfter, lineAt, REPLAY_MS, replayLabel } from '../src/app/trace/replay';
import { advanceReplay, stepReplay, tickOf } from '../src/app/trace/useReplay';
import { linesOf } from '../src/app/trace/feedLinesOf';
import { pickedWith, shareOnAxis } from '../src/app/trace/laneHands';
import { runTraceAction } from '../src/app/trace/keys';
import { useTrace, clipIds, clipSpans } from '../src/app/trace/store';

describe('shareOnAxis', () => {
  const box = { left: 100, width: 200 };

  it('maps the clip box ends to the ends of the visible range', () => {
    expect(shareOnAxis(100, box, [0.2, 0.6])).toBe(0.2);
    expect(shareOnAxis(300, box, [0.2, 0.6])).toBe(0.6);
  });

  it('maps the middle of the clip box to the middle of the range', () => {
    expect(shareOnAxis(200, box, [0.2, 0.6])).toBeCloseTo(0.4);
  });

  it('holds the range ends for a point outside the clip box', () => {
    expect(shareOnAxis(50, box, [0.2, 0.6])).toBe(0.2);
    expect(shareOnAxis(400, box, [0.2, 0.6])).toBe(0.6);
  });
});

describe('replay timing', () => {
  it('crosses the whole range in about 30 seconds at speed 1', () => {
    expect(headAfter(1, [[0, 1]], REPLAY_MS / 2, 1)).toBe(0.5);
    expect(headAfter(1, [[0, 1]], REPLAY_MS, 1)).toBe(1);
  });

  it('stops at the range end, however long the replay runs', () => {
    expect(headAfter(1, [[0.2, 0.6]], 10 * REPLAY_MS, 4)).toBe(0.6);
  });

  it('crosses a narrowed range in the same time, and double speed in half of it', () => {
    expect(headAfter(1, [[0.2, 0.6]], REPLAY_MS, 1)).toBe(0.6);
    expect(headAfter(1, [[0.2, 0.6]], REPLAY_MS / 2, 2)).toBe(0.6);
    expect(headAfter(1, [[0.2, 0.6]], REPLAY_MS / 4, 1)).toBeCloseTo(0.3);
  });

  it('starts at the range start when the head is outside the range', () => {
    expect(headAfter(0.9, [[0.2, 0.6]], 0, 1)).toBe(0.2);
    expect(headAfter(0.6, [[0.2, 0.6]], 0, 1)).toBe(0.2);
  });

  it('resumes from the head when it is inside the range', () => {
    expect(headAfter(0.3, [[0.2, 0.6]], REPLAY_MS / 10, 1)).toBeCloseTo(0.34);
  });

  it('stays at the start when the first frame is earlier than the replay start', () => {
    expect(headAfter(1, [[0.2, 0.6]], -5, 1)).toBe(0.2);
  });

  it('puts the line at the start of the phase when a phase is shown after a replay stopped inside the job', () => {
    const twoPhases: TraceJob = {
      id: 'job',
      source: 'test',
      phases: [
        { name: 'plan', kind: 'work', events: [event('a', 0, 100)] },
        { name: 'build', kind: 'work', events: [event('b', 500, 1000)] },
      ],
    };
    useTrace.setState({ job: twoPhases, range: [0, 1], settled: [0, 1], head: 0.3, from: 0.3, pinned: undefined, event: undefined, picked: new Set() });
    useTrace.getState().showPhase(1, false);
    const state = useTrace.getState();
    expect(lineAt(state.head, clipSpans(state), state.from)).toBe(0.5);
  });
});

describe('headAfter across spans', () => {
  const spans: [number, number][] = [
    [0, 0.2],
    [0.5, 0.6],
  ];

  it('moves through one span at the pace of its length', () => {
    expect(headAfter(0, spans, (REPLAY_MS / 2) * 0.2 / 0.3, 1)).toBeCloseTo(0.1);
  });

  it('jumps from the end of one span to the start of the next', () => {
    expect(headAfter(0, spans, REPLAY_MS * (0.2 / 0.3), 1)).toBeCloseTo(0.5);
    expect(headAfter(0, spans, REPLAY_MS * (0.25 / 0.3), 1)).toBeCloseTo(0.55);
  });

  it('stops at the end of the last span', () => {
    expect(headAfter(0, spans, 10 * REPLAY_MS, 1)).toBe(0.6);
  });

  it('starts over at the first span after the end', () => {
    expect(headAfter(0.6, spans, 0, 1)).toBe(0);
  });

  it('starts from from when from sits in a span and the head does not', () => {
    expect(headAfter(0.9, spans, 0, 1, { from: 0.55 })).toBe(0.55);
  });

  it('starts from the first span when from sits outside every span', () => {
    expect(headAfter(0.9, spans, 0, 1, { from: 0.3 })).toBe(0);
  });
});

describe('lineAt', () => {
  const spans: [number, number][] = [
    [0.1, 0.2],
    [0.5, 0.6],
  ];

  it('stands at the head while it is under 1', () => {
    expect(lineAt(0.55, spans, 0.1)).toBe(0.55);
  });

  it('stands at the end of the axis when the head is there, not at the start', () => {
    expect(lineAt(1, spans, undefined)).toBe(1);
  });

  it('stands at from when no head is set and from is set', () => {
    expect(lineAt(undefined, spans, 0.5)).toBe(0.5);
  });

  it('stands at the first span start when neither head nor from is set', () => {
    expect(lineAt(undefined, spans, undefined)).toBe(0.1);
  });
});

describe('filtersText', () => {
  it('names nothing when the whole job is on screen', () => {
    expect(filtersText({ range: [0, 1], hidden: new Set(), picked: new Set(), query: '' })).toEqual([]);
  });

  it('names every filter that is on', () => {
    expect(
      filtersText({ range: [0.1, 0.5], hidden: new Set(['model']), picked: new Set(['a', 'b']), query: 'fail' }),
    ).toEqual(['time 10%–50%', 'hidden lanes: model', '2 picked events', 'search "fail"']);
  });
});

describe('replayLabel', () => {
  it('names one event when the clip is one event', () => {
    expect(replayLabel(1, false)).toBe('Replay event');
  });

  it('counts the events when the clip is more than one', () => {
    expect(replayLabel(3, false)).toBe('Replay 3 events');
  });

  it('names the phase when a phase is open and no event is picked', () => {
    expect(replayLabel(0, true)).toBe('Replay phase');
  });

  it('is plain Replay when nothing is open', () => {
    expect(replayLabel(0, false)).toBe('Replay');
  });
});

const event = (id: string, start: number, end: number): TraceEvent => ({
  id,
  phase: 0,
  who: 'model',
  kind: 'step',
  title: id,
  start,
  end,
  failed: false,
});

// The job runs from 0 to 1000 ms, so the axis share of a time is time / 1000.
const job: TraceJob = {
  id: 'job',
  source: 'test',
  phases: [
    {
      name: 'work',
      kind: 'work',
      events: [event('first', 0, 100), event('second', 200, 300), event('last', 900, 1000)],
    },
  ],
};

/** Opens a replay of the clip with the given events, the playhead at `head`. */
function clipOf(pinned: string[], head: number | undefined, from?: number) {
  useTrace.setState({ job, range: [0, 1], settled: [0, 1], event: undefined, pinned, head, from, playing: true, speed: 1 });
  return useTrace.getState();
}

describe('tickOf', () => {
  it('plays one event of a job that goes on to its own end, then stops', () => {
    const state = clipOf(['first'], 0);
    const mid = tickOf(state, 3000, 1);
    expect(mid.head).toBeCloseTo(0.05);
    expect(mid.playing).toBe(true);
    expect(tickOf(state, 10000, 1)).toEqual({ head: 0.1, playing: false });
  });

  it('never gives a head between two events that are apart', () => {
    const state = clipOf(['first', 'second'], 0);
    for (let elapsed = 0; elapsed < 6000; elapsed += 100) {
      const { head } = tickOf(state, elapsed, 1);
      expect(head <= 0.1 || head >= 0.2).toBe(true);
    }
    expect(tickOf(state, 10000, 1)).toEqual({ head: 0.3, playing: false });
  });

  it('starts over from the first event when replay is pressed again after the end', () => {
    const state = clipOf(['first'], 0.1);
    expect(tickOf(state, 0, 1)).toEqual({ head: 0, playing: true });
  });

  it('ends the replay of the last event with the line at its end and playing off', () => {
    const state = clipOf(['last'], undefined);
    const end = tickOf(state, 10000, 1);
    expect(end).toEqual({ head: 1, playing: false });
    useTrace.setState({ head: end.head, playing: end.playing });
    expect(lineAt(useTrace.getState().head, clipSpans(useTrace.getState()), undefined)).toBe(1);
  });

  it('starts the last event over from its start when replay is pressed after it ended', () => {
    clipOf(['last'], 1);
    useTrace.setState({ playing: false });
    runTraceAction('replay');
    expect(tickOf(useTrace.getState(), 0, 1)).toEqual({ head: 0.9, playing: true });
  });

  it('leaves the line at the end of the job when the replay of the whole job ends', () => {
    const state = clipOf([], undefined);
    const { head } = tickOf(state, 1e9, 1);
    expect(head).toBe(1);
    useTrace.setState({ head, playing: false });
    expect(lineAt(head, clipSpans(useTrace.getState()), undefined)).toBe(1);
  });

  it('respects a chosen start inside the event', () => {
    const state = clipOf(['first'], 0.05, 0.05);
    expect(tickOf(state, 0, 1)).toEqual({ head: 0.05, playing: true });
  });
});

function reducedReplayOf(picked: string[]) {
  useTrace.setState({ job, range: [0, 1], settled: [0, 1], event: undefined, pinned: undefined, from: undefined, playing: true, picked: new Set(picked) });
  const visited: (string | undefined)[] = [];
  for (let tick = 0; tick < 4; tick++) {
    stepReplay();
    visited.push(useTrace.getState().event);
  }
  return { visited, playing: useTrace.getState().playing };
}

describe('reduced-motion replay', () => {
  it('goes through every event of the range, then stops', () => {
    expect(reducedReplayOf([])).toEqual({ visited: ['first', 'second', 'last', 'last'], playing: false });
  });

  it('goes only through the picked events, then stops', () => {
    expect(reducedReplayOf(['first', 'second'])).toEqual({ visited: ['first', 'second', 'second', 'second'], playing: false });
  });
});

describe('replay that stops at errors', () => {
  const failing: TraceJob = {
    id: 'job',
    source: 'test',
    phases: [
      {
        name: 'work',
        kind: 'work',
        events: [event('first', 0, 100), { ...event('second', 200, 300), failed: true }, { ...event('last', 900, 1000), failed: true }],
      },
    ],
  };

  function replayOf(stopAtErrors: boolean) {
    useTrace.setState({ job: failing, range: [0, 1], settled: [0, 1], event: undefined, pinned: undefined, from: undefined, head: 0, playing: true, speed: 1, picked: new Set(), stopAtErrors });
  }

  it('stops at the first error and opens its event', () => {
    replayOf(true);
    advanceReplay(linesOf(useTrace.getState()), 1e9, 1);
    const state = useTrace.getState();
    expect(state.event).toBe('second');
    expect(state.head).toBeCloseTo(0.3);
    expect(state.playing).toBe(false);
  });

  it('goes on from the error to the next one when replay is pressed again', () => {
    replayOf(true);
    advanceReplay(linesOf(useTrace.getState()), 1e9, 1);
    useTrace.setState({ playing: true });
    advanceReplay(linesOf(useTrace.getState()), 1e9, 1);
    expect(useTrace.getState().event).toBe('last');
  });

  it('keeps the clip on the failed event when the replay stops at its end', () => {
    useTrace.setState({ job: failing, range: [0, 1], settled: [0, 1], event: 'second', pinned: undefined, from: undefined, head: 0.2, playing: true, speed: 1, picked: new Set(), stopAtErrors: true, call: undefined });
    advanceReplay(linesOf(useTrace.getState()), 1e9, 1);
    const state = useTrace.getState();
    expect(state.event).toBe('second');
    expect(state.playing).toBe(false);
    expect(clipIds(state)).toEqual(['second']);
  });

  it('stops once at an error on the last instant of the job, and the next pass ends the replay', () => {
    useTrace.setState({ job: failing, range: [0, 1], settled: [0, 1], event: 'last', pinned: undefined, from: undefined, head: 0.9, playing: true, speed: 1, picked: new Set(), stopAtErrors: true, call: undefined });
    advanceReplay(linesOf(useTrace.getState()), 1e9, 1);
    expect(useTrace.getState().event).toBe('last');
    expect(useTrace.getState().playing).toBe(false);
    useTrace.setState({ playing: true });
    advanceReplay(linesOf(useTrace.getState()), 1e9, 1);
    const state = useTrace.getState();
    expect(state.head).toBe(1);
    expect(state.playing).toBe(false);
  });

  it('does not stop at an error before the chosen start', () => {
    useTrace.setState({ job: failing, range: [0, 1], settled: [0, 1], event: undefined, pinned: undefined, from: 0.5, head: undefined, playing: true, speed: 1, picked: new Set(), stopAtErrors: true, call: undefined });
    advanceReplay(linesOf(useTrace.getState()), 1000, 1);
    const state = useTrace.getState();
    expect(state.event).toBeUndefined();
    expect(state.playing).toBe(true);
    expect(state.head).toBeCloseTo(0.5333);
  });

  it('runs past the errors when the toggle is off', () => {
    replayOf(false);
    advanceReplay(linesOf(useTrace.getState()), 1e9, 1);
    const state = useTrace.getState();
    expect(state.event).toBeUndefined();
    expect(state.head).toBe(1);
    expect(state.playing).toBe(false);
  });
});

describe('picking closes the open event', () => {
  it('closes the open event when a pick is made', () => {
    useTrace.setState({ job, event: 'first' });
    useTrace.getState().pick(['second'], false);
    expect(useTrace.getState().event).toBeUndefined();
  });

  it('keeps the open event when the pick is empty', () => {
    useTrace.setState({ job, event: 'first' });
    useTrace.getState().pick([], false);
    expect(useTrace.getState().event).toBe('first');
  });
});

describe('Esc after a replay', () => {
  it('brings the whole tower back when the replay has stopped', () => {
    useTrace.setState({ job, event: 'first', head: 0.5, playing: false });
    runTraceAction('back');
    expect(useTrace.getState().head).toBeUndefined();
  });

  it('stops the replay and puts the line at rest while playing', () => {
    useTrace.setState({ job, event: 'first', head: 0.5, playing: true });
    runTraceAction('back');
    expect(useTrace.getState().playing).toBe(false);
    expect(useTrace.getState().head).toBeUndefined();
  });
});

describe('pickedWith', () => {
  it('picks the open event when nothing is picked and Ctrl lands on another event', () => {
    expect(pickedWith('first', new Set(), 'second')).toEqual(['first', 'second']);
  });

  it('unpicks the open event when Ctrl lands on it again', () => {
    expect(pickedWith('first', new Set(), 'first')).toEqual([]);
  });

  it('removes an already picked event and keeps the others', () => {
    expect(pickedWith(undefined, new Set(['a', 'b']), 'a')).toEqual(['b']);
  });
});
