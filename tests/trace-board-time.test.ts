import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceRun } from '../src/core/trace';
import { agentLanes, timeNote, timeShares } from '../src/app/trace/board/timeModel';

const MIN = 60e3;

function run(over: Partial<TraceRun> = {}): TraceRun {
  return { agent: 'coder', calls: 0, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...over };
}

function event(id: string, start: number, end: number, over: Partial<TraceEvent> = {}): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title: `title ${id}`, start, end, failed: false, ...over };
}

function runEvent(id: string, start: number, end: number, r: Partial<TraceRun> = {}, over: Partial<TraceEvent> = {}): TraceEvent {
  return event(id, start, end, { run: run(r), ...over });
}

function checkEvent(id: string, start: number, end: number): TraceEvent {
  return event(id, start, end, { kind: 'check', who: 'script', title: 'npm run check' });
}

describe('timeShares', () => {
  it('counts parallel runs once in agent time and span', () => {
    const events = [runEvent('a', 0, 10 * MIN), runEvent('b', 5 * MIN, 12 * MIN, { agent: 'reviewer' })];
    expect(timeShares(events)).toEqual({ all: 12 * MIN, agents: 12 * MIN, checks: 0, waiting: 0 });
  });

  it('counts a check between two runs as a check and as a wait', () => {
    const events = [runEvent('a', 0, 10 * MIN), checkEvent('c', 12 * MIN, 14 * MIN), runEvent('b', 15 * MIN, 20 * MIN)];
    expect(timeShares(events)).toEqual({ all: 20 * MIN, agents: 15 * MIN, checks: 2 * MIN, waiting: 3 * MIN });
  });

  it('counts a check that overlaps a run only for the part past the run', () => {
    const events = [runEvent('a', 0, 10 * MIN), checkEvent('c', 8 * MIN, 12 * MIN)];
    expect(timeShares(events)).toEqual({ all: 12 * MIN, agents: 10 * MIN, checks: 2 * MIN, waiting: 0 });
  });

  it('does not count a pause under a second as waiting', () => {
    const events = [runEvent('a', 0, MIN), runEvent('b', MIN + 500, 2 * MIN)];
    expect(timeShares(events).waiting).toBe(0);
  });

  it('gives zero for no events', () => {
    expect(timeShares([])).toEqual({ all: 0, agents: 0, checks: 0, waiting: 0 });
  });
});

describe('agentLanes', () => {
  it('gives one lane per agent that ran', () => {
    const lanes = agentLanes([runEvent('a', 0, MIN), runEvent('b', 0, MIN, { agent: 'reviewer' })]);
    expect(lanes.map((l) => l.track)).toEqual(['coder', 'reviewer']);
  });

  it('keeps the busiest five agents and puts the rest in one last lane', () => {
    const events = Array.from({ length: 8 }, (_, i) => runEvent(`r${i}`, 0, (i + 1) * MIN, { agent: `a${i + 1}` }));
    const lanes = agentLanes(events);
    expect(lanes.map((l) => l.track)).toEqual(['a4', 'a5', 'a6', 'a7', 'a8', 'other agents']);
    expect(lanes[5]?.n).toBe(3);
  });

  it('gives no lane for no run', () => {
    expect(agentLanes([])).toEqual([]);
  });
});

describe('timeNote', () => {
  it('names the agents and the span with no wait', () => {
    const events = [runEvent('a', 0, 10 * MIN), runEvent('b', 5 * MIN, 12 * MIN, { agent: 'reviewer' })];
    expect(timeNote(events)).toBe('Of 12 min, agents worked 12 min.');
  });

  it('adds the checks and the waiting, with the longest wait after a run', () => {
    const events = [runEvent('a', 0, 10 * MIN), checkEvent('c', 12 * MIN, 14 * MIN), runEvent('b', 15 * MIN, 20 * MIN)];
    expect(timeNote(events)).toBe(
      'Of 20 min, agents worked 15 min, automatic checks took 2 min and nothing was running for 3 min. The longest wait, 2.0 min, came after a run of coder.',
    );
  });

  it('joins two parts with and, without a check part', () => {
    const events = [runEvent('a', 0, 10 * MIN), runEvent('b', 15 * MIN, 20 * MIN)];
    expect(timeNote(events)).toBe(
      'Of 20 min, agents worked 15 min and nothing was running for 5 min. The longest wait, 5.0 min, came after a run of coder.',
    );
  });

  it('says a wait came after a run that did not finish', () => {
    const events = [runEvent('a', 0, 5 * MIN, { agent: 'reviewer' }, { failed: true }), runEvent('b', 10 * MIN, 20 * MIN)];
    expect(timeNote(events)).toBe(
      'Of 20 min, agents worked 15 min and nothing was running for 5 min. The longest wait, 5.0 min, came after a run of reviewer that did not finish.',
    );
  });

  it('rounds a wait of ten minutes or more to whole minutes', () => {
    const events = [event('x', 0, 2 * MIN, { title: 'Install dependencies' }), runEvent('b', 12 * MIN, 15 * MIN)];
    expect(timeNote(events)).toBe(
      'Of 15 min, agents worked 3 min and nothing was running for 10 min. The longest wait, 10 min, came after “Install dependencies”.',
    );
  });

  it('cuts a long title of the event before the wait to 60 characters', () => {
    const title = 'x'.repeat(80);
    const events = [event('x', 0, 2 * MIN, { title }), runEvent('b', 12 * MIN, 15 * MIN)];
    expect(timeNote(events)).toContain(`came after “${'x'.repeat(59)}…”.`);
  });

  it('describes an empty job', () => {
    expect(timeNote([])).toBe('Of 0 min, agents worked 0 min.');
  });
});
