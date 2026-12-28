import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceJob, TraceRun, TraceStep } from '../src/core/trace';
import { AnalysisModels } from '../src/app/trace/AnalysisModels';
import { cachedShare, callRates, contextLines, cutAnswers, modelSpeed } from '../src/app/trace/modelCalls';

function call(start: number, end: number, extra: Partial<TraceStep> = {}): TraceStep {
  return { kind: 'call', name: 'call', failed: false, start, end, tone: 'read', cut: false, ...extra };
}

function run(agent: string, steps: TraceStep[], model = 'm'): TraceRun {
  return { agent, model, calls: steps.length, rebuilt: false, inputs: [], steps, files: [], findings: [] };
}

function runEvent(id: string, start: number, r: TraceRun): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title: `title ${id}`, start, end: start + 1e5, failed: false, run: r };
}

function job(events: TraceEvent[]): TraceJob {
  return { phases: [{ name: 'work', kind: 'work', events }] } as unknown as TraceJob;
}

describe('model speed', () => {
  it('gives no usual or slow value when no call has a duration', () => {
    const [row] = modelSpeed([runEvent('a', 0, run('coder', [call(5, 5)]))]);
    expect(row).toEqual({ model: 'm', calls: 1, timed: 0, usual: undefined, slow: undefined, perSecond: undefined });
  });

  it('takes the middle duration as usual and the 9th of 10 as slow', () => {
    const steps = Array.from({ length: 10 }, (_, i) => call(0, (i + 1) * 100));
    const [row] = modelSpeed([runEvent('a', 0, run('coder', steps))]);
    expect(row.usual).toBe(500);
    expect(row.slow).toBe(900);
    expect(row.timed).toBe(10);
  });

  it('gives a single timed call as both usual and slow', () => {
    const [row] = modelSpeed([runEvent('a', 0, run('coder', [call(0, 2000, { outputTokens: 100 })]))]);
    expect(row.usual).toBe(2000);
    expect(row.slow).toBe(2000);
    expect(row.perSecond).toBe(50);
  });

  it('leaves out tokens a second for a call of 500 ms or less or with 50 tokens or fewer', () => {
    const quick = call(0, 500, { outputTokens: 400 });
    const short = call(0, 2000, { outputTokens: 50 });
    const [row] = modelSpeed([runEvent('a', 0, run('coder', [quick, short]))]);
    expect(row.perSecond).toBeUndefined();
  });
});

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

describe('model cards markup', () => {
  const noop = () => undefined;

  it('shows the three cards for a small job with their notes and the context ratio', () => {
    const steps = [1000, 2000, 3000, 4000, 5000].map((n, i) => call(i * 1000, i * 1000 + 1000, { inputTokens: n, limited: i === 0 }));
    const events = [runEvent('a', 0, run('coder', steps, 'opus'))];
    const html = renderToStaticMarkup(createElement(AnalysisModels, { job: job(events), events, onOpen: noop, onPick: noop }));
    expect(html).toContain('Were answers cut short?');
    expect(html).toContain('1 of 5');
    expect(html).toContain('How fast was each model?');
    expect(html).toContain('few calls');
    expect(html).toContain('How much did the context grow?');
    expect(html).toContain('The largest reached 5k tokens, 5.0 times its first call.');
  });

  it('ends a run of 5 calls before the end of a run of 10 on the same call scale', () => {
    const five = runEvent('five', 0, run('coder', [1, 2, 3, 4, 5].map((n, i) => call(i, i + 1, { inputTokens: n * 1000 }))));
    const ten = runEvent('ten', 10, run('tester', Array.from({ length: 10 }, (_, i) => call(i, i + 1, { inputTokens: (i + 1) * 1000 }))));
    const events = [five, ten];
    const html = renderToStaticMarkup(createElement(AnalysisModels, { job: job(events), events, onOpen: noop, onPick: noop }));
    const ends = [...html.matchAll(/<polyline[^>]*points="([^"]+)"/g)].map((m) => m[1].split(' ').at(-1)?.split(',')[0]);
    expect(ends[2]).toBe('310');
    expect(ends[0]).not.toBe(ends[2]);
  });

  it('shows an agent with no cut answer as plain text, not a button', () => {
    const half = runEvent('a', 0, run('coder', [call(0, 1, { limited: true }), call(1, 2, { limited: false })]));
    const none = runEvent('b', 0, run('tester', [call(0, 1, { limited: false })]));
    const events = [half, none];
    const html = renderToStaticMarkup(createElement(AnalysisModels, { job: job(events), events, onOpen: noop, onPick: noop }));
    expect(html).toContain('<button class="bar-name">coder</button>');
    expect(html).toContain('<span class="bar-name">tester</span>');
    expect(html).not.toContain('>tester</button>');
  });

  it('renders nothing for a job with no calls', () => {
    const events = [runEvent('a', 0, run('coder', []))];
    const html = renderToStaticMarkup(createElement(AnalysisModels, { job: job(events), events, onOpen: noop, onPick: noop }));
    expect(html).toBe('');
  });
});
