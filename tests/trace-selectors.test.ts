import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceJob, TraceRun, TraceStep } from '../src/core/trace';
import { focusedEvents, scopedPhases, shownEvents } from '../src/app/trace/selectors';

function run(overrides: Partial<TraceRun> = {}): TraceRun {
  return { agent: 'coder', calls: 1, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...overrides };
}

function step(name: string): TraceStep {
  return { kind: 'tool', name, failed: false, start: 0, end: 1, tone: 'read', untimed: false, cut: false };
}

const write: TraceEvent = {
  id: 'a',
  phase: 0,
  who: 'model',
  kind: 'run',
  title: 'coder: write login',
  start: 0,
  end: 100,
  failed: false,
  run: run({ files: ['src/Login.ts'] }),
};

const review: TraceEvent = {
  id: 'b',
  phase: 0,
  who: 'model',
  kind: 'run',
  title: 'reviewer: review',
  start: 100,
  end: 200,
  failed: false,
  run: run({ agent: 'reviewer', verdict: 'changes', steps: [step('rg')] }),
};

const refine: TraceEvent = {
  id: 'c',
  phase: 1,
  who: 'person',
  kind: 'note',
  title: 'Refine the plan',
  start: 200,
  end: 300,
  failed: false,
};

const job: TraceJob = {
  id: 'job',
  source: 'test',
  phases: [
    { name: 'Build', kind: 'work', events: [write, review] },
    { name: 'Refine', kind: 'plan', events: [refine] },
  ],
};

const ids = (events: TraceEvent[]) => events.map((e) => e.id);

describe('shownEvents', () => {
  it('keeps the events that overlap the range', () => {
    expect(ids(shownEvents(job, false, [0, 0.3], new Set()))).toEqual(['a']);
  });

  it('drops the events on a hidden track', () => {
    expect(ids(shownEvents(job, false, [0, 1], new Set(['reviewer'])))).toEqual(['a', 'c']);
  });
});

describe('focusedEvents', () => {
  it('narrows shown events to the picked ids, then to the query', () => {
    const shown = shownEvents(job, false, [0, 1], new Set());
    expect(ids(focusedEvents(shown, new Set(['a', 'b']), 'REVIEW'))).toEqual(['b']);
    expect(ids(focusedEvents(shown, new Set(['a', 'c']), 'LOGIN'))).toEqual(['a']);
  });

  it('matches the title, agent, files and step names in any case', () => {
    const shown = shownEvents(job, false, [0, 1], new Set());
    expect(ids(focusedEvents(shown, new Set(), 'refine'))).toEqual(['c']);
    expect(ids(focusedEvents(shown, new Set(), 'REVIEWER'))).toEqual(['b']);
    expect(ids(focusedEvents(shown, new Set(), 'src/login'))).toEqual(['a']);
    expect(ids(focusedEvents(shown, new Set(), 'RG'))).toEqual(['b']);
  });

  it('returns nothing and no phases when no event matches', () => {
    const focused = focusedEvents(shownEvents(job, false, [0, 1], new Set()), new Set(), 'zzz');
    expect(focused).toEqual([]);
    expect(scopedPhases(job, focused)).toEqual([]);
  });

  it('returns the same array for the same inputs', () => {
    const shown = shownEvents(job, false, [0, 1], new Set());
    const picked = new Set(['a']);
    expect(focusedEvents(shown, picked, 'login')).toBe(focusedEvents(shown, picked, 'login'));
  });
});

describe('scopedPhases', () => {
  it('keeps only the focused events and drops phases left empty', () => {
    expect(scopedPhases(job, [write])).toEqual([{ name: 'Build', kind: 'work', events: [write] }]);
  });

  it('returns the same array for the same inputs', () => {
    const focused = [write];
    expect(scopedPhases(job, focused)).toBe(scopedPhases(job, focused));
  });
});

describe('shownEvents memoisation', () => {
  it('returns the same array for the same inputs', () => {
    const hidden = new Set<string>();
    const range: [number, number] = [0, 1];
    expect(shownEvents(job, false, range, hidden)).toBe(shownEvents(job, false, range, hidden));
  });

  it('keeps the last two results, so two callers that alternate each get their own array back', () => {
    const hidden = new Set<string>();
    const whole: [number, number] = [0, 1];
    const early: [number, number] = [0, 0.3];
    const first = shownEvents(job, false, whole, hidden);
    shownEvents(job, false, early, hidden);
    expect(shownEvents(job, false, whole, hidden)).toBe(first);
  });
});
