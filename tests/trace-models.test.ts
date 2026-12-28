import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceRun, TraceStep } from '../src/core/trace';
import { cachedShare, callRates, contextLines, cutAnswers } from '../src/app/trace/modelCalls';

function call(start: number, end: number, extra: Partial<TraceStep> = {}): TraceStep {
  return { kind: 'call', name: 'call', failed: false, start, end, tone: 'read', cut: false, ...extra };
}

function run(agent: string, steps: TraceStep[], model = 'm'): TraceRun {
  return { agent, model, calls: steps.length, rebuilt: false, inputs: [], steps, files: [], findings: [] };
}

function runEvent(id: string, start: number, r: TraceRun): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title: `title ${id}`, start, end: start + 1e5, failed: false, run: r };
}

describe('cut answers', () => {
  it('ignores calls that do not record whether they were limited', () => {
    expect(cutAnswers([runEvent('a', 0, run('coder', [call(0, 1)]))])).toEqual([]);
  });

  it('counts one known call and a cut call with its run', () => {
    const e = runEvent('a', 0, run('coder', [call(0, 1, { limited: true })]));
    expect(cutAnswers([e])).toEqual([{ agent: 'coder', cut: 1, known: 1, events: [e] }]);
  });

  it('lists the agent with the largest share of cut answers first', () => {
    const half = runEvent('a', 0, run('coder', [call(0, 1, { limited: true }), call(1, 2, { limited: false })]));
    const none = runEvent('b', 0, run('tester', [call(0, 1, { limited: false })]));
    expect(cutAnswers([none, half]).map((r) => r.agent)).toEqual(['coder', 'tester']);
  });
});

describe('context lines', () => {
  it('leaves out a run with 2 calls and keeps one with 3', () => {
    const two = runEvent('a', 0, run('coder', [1, 2].map((n, i) => call(i, i + 1, { inputTokens: n }))));
    const three = runEvent('b', 10, run('coder', [1, 2, 3].map((n, i) => call(i, i + 1, { inputTokens: n }))));
    expect(contextLines([two, three])).toEqual([{ event: three, points: [1, 2, 3] }]);
  });

  it('keeps the runs in time order', () => {
    const late = runEvent('late', 100, run('coder', [1, 2, 3, 4, 5].map((n, i) => call(i, i + 1, { inputTokens: n }))));
    const early = runEvent('early', 0, run('coder', [1, 2, 3, 4, 5].map((n, i) => call(i, i + 1, { inputTokens: n }))));
    expect(contextLines([late, early]).map((l) => l.event.id)).toEqual(['early', 'late']);
  });
});

describe('call rates', () => {
  it('lists the models with most calls first and gives each its usual rate', () => {
    const coder = runEvent('a', 0, run('coder', [call(0, 2000, { outputTokens: 100 })], 'opus'));
    const tester = runEvent('b', 0, run('tester', [call(0, 2000, { outputTokens: 200 }), call(0, 2000, { outputTokens: 400 })], 'haiku'));
    const rates = callRates([coder, tester]);
    expect(rates.map((r) => r.model)).toEqual(['haiku', 'opus']);
    expect(rates[0].usual).toBe(100);
    expect(rates[1].usual).toBe(50);
  });

  it('leaves out a model with no rated call', () => {
    expect(callRates([runEvent('a', 0, run('coder', [call(0, 400, { outputTokens: 300 })]))])).toEqual([]);
  });
});

describe('cached share', () => {
  it('gives the share of input tokens read from the cache', () => {
    const e = runEvent('a', 0, { ...run('coder', []), inputTokens: 1000, cachedTokens: 850 });
    expect(cachedShare(e)).toBe(0.85);
  });

  it('gives nothing when the cache is not recorded or the input is 0', () => {
    expect(cachedShare(runEvent('a', 0, { ...run('coder', []), inputTokens: 1000 }))).toBeUndefined();
    expect(cachedShare(runEvent('b', 0, { ...run('coder', []), inputTokens: 0, cachedTokens: 0 }))).toBeUndefined();
  });
});
