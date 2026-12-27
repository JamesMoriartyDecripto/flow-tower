import { describe, expect, it, beforeEach } from 'vitest';
import type { TraceEvent, TraceJob, TraceStep } from '../src/core/trace';
import { momentOf } from '../src/app/trace/feedMoment';
import { nowLines, type Working } from '../src/app/trace/feedNow';
import { useTrace } from '../src/app/trace/store';

function call(extra: Partial<TraceStep> = {}): TraceStep {
  return { kind: 'call', name: 'model', failed: false, start: 0, end: 1, tone: 'read', cut: false, ...extra } as TraceStep;
}

function working(extra: Partial<Working>): Working {
  return { event: 'e', agent: 'Ana', model: 'm1', ...extra };
}

describe('nowLines', () => {
  it('says the model is awaited for a call, with its calls and cost so far', () => {
    expect(nowLines(working({ now: call(), calls: 2, cost: 0.5 }))).toEqual(['Ana (m1)', 'waiting for the model · 2 calls · $0.500 so far']);
  });

  it('names the tool and its target for a tool step', () => {
    const now = call({ kind: 'tool', name: 'read', target: 'src/a.ts' });
    expect(nowLines(working({ now, calls: 1 }))).toEqual(['Ana (m1)', 'read src/a.ts · 1 call']);
  });

  it('shows no cost while none is known, never unknown', () => {
    const [, second] = nowLines(working({ now: call(), calls: 1 }));
    expect(second).toBe('waiting for the model · 1 call');
    expect(second).not.toContain('unknown');
  });

  it('says starting when no step has begun yet', () => {
    expect(nowLines(working({ calls: 0 }))).toEqual(['Ana (m1)', 'starting · 0 calls']);
  });

  it('says a rebuilt run has calls without times instead of a count and cost', () => {
    expect(nowLines(working({ now: call(), rebuilt: true }))).toEqual(['Ana (m1)', 'waiting for the model · its calls have no times']);
  });
});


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
