import { describe, expect, it, beforeEach } from 'vitest';
import type { TraceEvent, TraceJob } from '../src/core/trace';
import { momentOf } from '../src/app/trace/feedMoment';
import { useTrace } from '../src/app/trace/store';

function event(id: string, start: number, end: number): TraceEvent {
  return { id, title: id, who: 'script', kind: 'step', phase: 0, start, end, failed: false } as TraceEvent;
}

const job: TraceJob = {
  id: 'job',
  source: 'squad',
  phases: [{ name: 'Work', kind: 'work', events: [event('a', 0, 1000), event('b', 2000, 5000)] }],
};

describe('momentOf', () => {
  beforeEach(() => {
    useTrace.setState({ job, range: [0, 1], settled: [0, 1], head: undefined, from: undefined, playing: false, pinned: undefined, event: undefined, picked: new Set(), hidden: new Set(), query: '' });
  });

  it('is the end of the job at rest with no start chosen', () => {
    expect(momentOf(useTrace.getState())).toBe(5000);
  });

  it('is the chosen start when no replay runs', () => {
    useTrace.setState({ from: 0.5 });
    expect(momentOf(useTrace.getState())).toBe(2500);
  });

  it('is the head while a replay runs, ahead of the chosen start', () => {
    useTrace.setState({ head: 0.2, from: 0.5, playing: true });
    expect(momentOf(useTrace.getState())).toBe(1000);
  });
});
