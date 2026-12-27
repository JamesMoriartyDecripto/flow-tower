import { describe, expect, it, beforeEach } from 'vitest';
import type { TraceEvent, TraceEventRow, TraceJob, TraceRunRow, TraceStep } from '../src/core/trace';
import { buildJob } from '../src/core/trace-job';
import { momentOf } from '../src/app/trace/feedMoment';
import { feedAt, feedLines, shortTarget } from '../src/app/trace/feedModel';
import { feedEvents } from '../src/app/trace/feedLinesOf';
import { nowLines, type Working } from '../src/app/trace/feedNow';
import { useTrace } from '../src/app/trace/store';

function call(extra: Partial<TraceStep> = {}): TraceStep {
  return { kind: 'call', name: 'model', failed: false, start: 0, end: 1, tone: 'read', cut: false, ...extra } as TraceStep;
}

function working(extra: Partial<Working>): Working {
  return { event: 'e', agent: 'Ana', model: 'm1', ...extra };
}

describe('shortTarget', () => {
  it('shows a long path by its last two parts', () => {
    expect(shortTarget('src/app/trace/Lanes.tsx')).toBe('trace/Lanes.tsx');
  });

  it('shows a path of one part as it is', () => {
    expect(shortTarget('README.md')).toBe('README.md');
  });

  it('shows a command with a slash and spaces as it is', () => {
    expect(shortTarget('node scripts/run.mjs --dry-run')).toBe('node scripts/run.mjs --dry-run');
  });
});

describe('feed lines of two files with the same last two parts', () => {
  it('keep both lines and show the shortened path on each', () => {
    const tool = (name: string, target: string, at: number) => call({ kind: 'tool', name, target, start: at, end: at + 1 });
    const event = {
      id: 'ev',
      title: 'ev',
      who: 'script',
      kind: 'step',
      phase: 0,
      start: 0,
      end: 10,
      failed: false,
      run: { agent: 'Ana', steps: [tool('read', 'app/trace/Lanes.tsx', 1), tool('read', 'core/trace/Lanes.tsx', 3)], rebuilt: false, calls: 0 },
    } as TraceEvent;
    const lines = feedLines([event]);
    const shown = feedAt(lines, 10, 'calls');
    expect(shown.map((line) => line.full)).toEqual(['read core/trace/Lanes.tsx', 'read app/trace/Lanes.tsx']);
    expect(shown.map((line) => line.what)).toEqual(['read trace/Lanes.tsx', 'read trace/Lanes.tsx']);
    expect(shown.map((line) => line.count)).toEqual([1, 1]);
  });
});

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

const T0 = Date.UTC(2026, 0, 1);
const MIN = 60_000;
const KEY = { source: 'squad', project: 'demo', job: '1' };

function traceRun(id: string, startMin: number, endMin: number): TraceRunRow {
  return {
    id,
    source: KEY.source,
    tower: null,
    project: KEY.project,
    job: KEY.job,
    phase: null,
    agent: 'developer',
    model: 'model-a',
    node: null,
    commitSha: null,
    parentId: null,
    configHash: null,
    started: T0 + startMin * MIN,
    ended: T0 + endMin * MIN,
    outcome: 'finish',
    mode: null,
    cost: 0,
    promptTokens: 0,
    cachedTokens: 0,
    outputTokens: 0,
  };
}

function traceRow(id: string, runId: string, atMin: number): TraceEventRow {
  const at = T0 + atMin * MIN;
  return {
    id,
    source: KEY.source,
    tower: null,
    runId,
    project: KEY.project,
    job: KEY.job,
    phase: null,
    kind: 'call',
    name: 'edit_file',
    started: at,
    ended: at,
    status: null,
    data: {},
    input: null,
    output: null,
  };
}

describe('feedEvents', () => {
  const overlapping = buildJob(KEY, [traceRun('run-a', 0, 10), traceRun('run-b', 2, 12)], [traceRow('ev-a', 'run-a', 1), traceRow('ev-b', 'run-b', 3)]);

  beforeEach(() => {
    useTrace.setState({ job: overlapping, range: [0, 1], settled: [0, 1], head: undefined, from: undefined, playing: false, pinned: undefined, event: undefined, picked: new Set(), hidden: new Set(), query: '' });
  });

  it('holds every event of the job when nothing is chosen', () => {
    expect(feedEvents(useTrace.getState()).map((e) => e.id).sort()).toEqual(['run-a', 'run-b']);
  });

  it('holds only the pinned run when one is chosen', () => {
    useTrace.setState({ pinned: ['run-a'] });
    expect(feedEvents(useTrace.getState()).map((e) => e.id)).toEqual(['run-a']);
  });
});
