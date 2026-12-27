import { beforeEach, describe, expect, it } from 'vitest';
import { spaceKey, traceKey, runTraceAction } from '../src/app/trace/keys';
import { useTrace } from '../src/app/trace/store';
import type { TraceEvent, TraceJob, TraceRun } from '../src/core/trace';

const MIN = 60e3;

function run(agent: string): TraceRun {
  return { agent, calls: 1, rebuilt: false, inputs: [], steps: [], files: [], findings: [] };
}

function event(id: string, start: number, end: number): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title: id, start, end, failed: false, run: run('coder') };
}

const job: TraceJob = {
  id: 'job-2',
  source: 'squad',
  phases: [
    { name: 'Plan', kind: 'plan', events: [event('p1', 0, MIN), event('p2', MIN, 2 * MIN)] },
    { name: 'Review', kind: 'review', events: [event('r1', 20 * MIN, 21 * MIN)] },
  ],
};

beforeEach(() => {
  useTrace.setState(useTrace.getInitialState(), true);
  useTrace.setState({ job });
});

const press = (code: string, mods: { shift?: boolean; ctrl?: boolean; alt?: boolean; meta?: boolean } = {}) => ({
  code,
  shiftKey: !!mods.shift,
  ctrlKey: !!mods.ctrl,
  altKey: !!mods.alt,
  metaKey: !!mods.meta,
});

const key = (k: string, mods: { ctrl?: boolean; alt?: boolean; meta?: boolean } = {}) => ({
  key: k,
  ctrlKey: !!mods.ctrl,
  altKey: !!mods.alt,
  metaKey: !!mods.meta,
});

describe('trace and analysis keys', () => {
  it('maps each key to its action', () => {
    expect(traceKey(key('ArrowLeft'))).toBe('prevEvent');
    expect(traceKey(key('ArrowRight'))).toBe('nextEvent');
    expect(traceKey(key('ArrowUp'))).toBe('prevPhase');
    expect(traceKey(key('ArrowDown'))).toBe('nextPhase');
    expect(traceKey(key(' '))).toBe('replay');
    expect(traceKey(key('Home'))).toBe('whole');
    expect(traceKey(key('n'))).toBe('nextProblem');
    expect(traceKey(key('i'))).toBe('rangeStart');
    expect(traceKey(key('o'))).toBe('rangeEnd');
    expect(traceKey(key('f'))).toBe('phaseOnly');
    expect(traceKey(key('/'))).toBe('search');
    expect(traceKey(key('Escape'))).toBe('back');
  });

  it('reads letters in any case', () => {
    expect(traceKey(key('N'))).toBe('nextProblem');
    expect(traceKey(key('F'))).toBe('phaseOnly');
  });

  it('refuses every key with Ctrl, Alt or Meta, so browser shortcuts keep working', () => {
    for (const mods of [{ ctrl: true }, { alt: true }, { meta: true }]) {
      expect(traceKey(key('ArrowLeft', mods))).toBeUndefined();
      expect(traceKey(key('n', mods))).toBeUndefined();
      expect(traceKey(key(' ', mods))).toBeUndefined();
      expect(traceKey(key('Escape', mods))).toBeUndefined();
    }
  });

  it('maps Z to shrinking the frames', () => {
    expect(traceKey(key('z'))).toBe('shrink');
    expect(traceKey(key('Z'))).toBe('shrink');
  });

  it('refuses keys that have no trace action', () => {
    expect(traceKey(key('q'))).toBeUndefined();
    expect(traceKey(key('Enter'))).toBeUndefined();
  });

  it.each([
    ['ArrowLeft', 'prevEvent'],
    ['ArrowRight', 'nextEvent'],
    ['ArrowUp', 'prevPhase'],
    ['ArrowDown', 'nextPhase'],
    [' ', 'replay'],
    ['Home', 'whole'],
    ['n', 'nextProblem'],
    ['i', 'rangeStart'],
    ['o', 'rangeEnd'],
    ['f', 'phaseOnly'],
    ['/', 'search'],
    ['Escape', 'back'],
    ['z', 'shrink'],
  ])('gives %j the action %s', (k, action) => {
    expect(traceKey(key(k))).toBe(action);
  });
});

describe('playback and range actions', () => {
  it('toggles the replay on Space', () => {
    runTraceAction('replay');
    expect(useTrace.getState().playing).toBe(true);
    runTraceAction('replay');
    expect(useTrace.getState().playing).toBe(false);
  });

  it('moves the range start to the open event and keeps the end', () => {
    useTrace.setState({ event: 'p2', range: [0, 0.9] });
    runTraceAction('rangeStart');
    const [a, b] = useTrace.getState().range;
    expect(a).toBeGreaterThan(0);
    expect(b).toBe(0.9);
  });

  it('moves the range end to the open event and keeps the start', () => {
    useTrace.setState({ event: 'p1', range: [0, 0.9] });
    runTraceAction('rangeEnd');
    const [a, b] = useTrace.getState().range;
    expect(a).toBe(0);
    expect(b).toBeLessThan(0.9);
    expect(b).toBeGreaterThan(0);
  });

  it('leaves the range alone when no event is open', () => {
    useTrace.setState({ event: undefined, range: [0, 0.9] });
    runTraceAction('rangeStart');
    runTraceAction('rangeEnd');
    expect(useTrace.getState().range).toEqual([0, 0.9]);
  });

  it('steps to the first phase on Down, then to the next', () => {
    runTraceAction('nextPhase');
    expect(useTrace.getState().phase).toBe(0);
    runTraceAction('nextPhase');
    expect(useTrace.getState().phase).toBe(1);
  });
});

describe('trace actions on the open event and phase', () => {
  it('keeps the open event when F narrows to its phase', () => {
    useTrace.setState({ event: 'p2' });
    runTraceAction('phaseOnly');
    expect(useTrace.getState()).toMatchObject({ phase: 0, event: 'p2' });
  });

  it('closes the open event when Home shows the whole job', () => {
    useTrace.setState({ event: 'r1', phase: 1, range: [0.5, 0.6] });
    runTraceAction('whole');
    expect(useTrace.getState()).toMatchObject({ phase: undefined, event: undefined, range: [0, 1] });
  });

  it('brings the playhead back to rest and stops a paused replay on Home', () => {
    useTrace.setState({ head: 0.4, playing: false, event: 'r1' });
    runTraceAction('whole');
    expect(useTrace.getState()).toMatchObject({ head: undefined, playing: false, event: undefined });
  });

  it('does nothing on Up with no phase open, keeping the filters', () => {
    useTrace.setState({ hidden: new Set(['coder']), range: [0.2, 0.3] });
    runTraceAction('prevPhase');
    expect(useTrace.getState()).toMatchObject({ phase: undefined, range: [0.2, 0.3] });
    expect([...useTrace.getState().hidden]).toEqual(['coder']);
  });

  it('gives the whole job on Up from the first phase', () => {
    useTrace.setState({ phase: 0, hidden: new Set(['coder']), range: [0, 0.1] });
    runTraceAction('prevPhase');
    expect(useTrace.getState()).toMatchObject({ phase: undefined, range: [0, 1] });
    expect(useTrace.getState().hidden.size).toBe(0);
  });
});

describe('Esc steps back: event, then phase, then filters', () => {
  it('closes the open event first and keeps the filters', () => {
    useTrace.setState({ event: 'a1', phase: 0, hidden: new Set(['coder']) });
    runTraceAction('back');
    expect(useTrace.getState()).toMatchObject({ event: undefined, phase: 0 });
    expect([...useTrace.getState().hidden]).toEqual(['coder']);
  });

  it('then closes the phase, and clears the filters last', () => {
    useTrace.setState({ phase: 0, range: [0, 0.5], hidden: new Set(['coder']) });
    runTraceAction('back');
    expect(useTrace.getState()).toMatchObject({ phase: undefined, range: [0, 1] });
    expect([...useTrace.getState().hidden]).toEqual(['coder']);
    runTraceAction('back');
    expect(useTrace.getState().hidden.size).toBe(0);
  });

  it('peels back event, phase with its range, then filters, one press each', () => {
    useTrace.setState({ event: 'p1', phase: 0, range: [0.1, 0.5], hidden: new Set(['coder']) });
    runTraceAction('back');
    expect(useTrace.getState()).toMatchObject({ event: undefined, phase: 0, range: [0.1, 0.5] });
    runTraceAction('back');
    expect(useTrace.getState()).toMatchObject({ phase: undefined, range: [0, 1] });
    expect([...useTrace.getState().hidden]).toEqual(['coder']);
    runTraceAction('back');
    expect(useTrace.getState()).toMatchObject({ phase: undefined, range: [0, 1] });
    expect(useTrace.getState().hidden.size).toBe(0);
  });
});

describe('workspace keys (Shift+1 to Shift+3)', () => {
  it('opens Tower, Trace and Analysis from Shift+1, Shift+2 and Shift+3', () => {
    expect(spaceKey(press('Digit1', { shift: true }))).toBe('tower');
    expect(spaceKey(press('Digit2', { shift: true }))).toBe('trace');
    expect(spaceKey(press('Digit3', { shift: true }))).toBe('analysis');
  });

  it('refuses the same digit with Ctrl, Alt or Meta, and accepts it with Shift alone', () => {
    expect(spaceKey(press('Digit2', { shift: true, ctrl: true }))).toBeUndefined();
    expect(spaceKey(press('Digit2', { shift: true, alt: true }))).toBeUndefined();
    expect(spaceKey(press('Digit2', { shift: true, meta: true }))).toBeUndefined();
    expect(spaceKey(press('Digit2', { shift: true }))).toBe('trace');
  });

  it('refuses a digit without Shift', () => {
    expect(spaceKey(press('Digit1'))).toBeUndefined();
  });

  it('refuses other keys, and Shift+4 (no fourth workspace)', () => {
    expect(spaceKey(press('KeyA', { shift: true }))).toBeUndefined();
    expect(spaceKey(press('Digit4', { shift: true }))).toBeUndefined();
  });
});
