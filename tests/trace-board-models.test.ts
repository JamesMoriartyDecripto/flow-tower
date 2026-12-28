import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceRun, TraceStep } from '../src/core/trace';
import { ContextChart } from '../src/app/trace/board/ContextChart';
import { SpeedChart } from '../src/app/trace/board/SpeedChart';

function call(start: number, end: number, extra: Partial<TraceStep> = {}): TraceStep {
  return { kind: 'call', name: 'call', failed: false, start, end, tone: 'read', cut: false, ...extra };
}

function run(agent: string, steps: TraceStep[], extra: Partial<TraceRun> = {}): TraceRun {
  return { agent, model: 'm', calls: steps.length, rebuilt: false, inputs: [], steps, files: [], findings: [], ...extra };
}

function runEvent(id: string, title: string, r: TraceRun): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title, start: 0, end: 1e5, failed: false, run: r };
}

const noop = () => undefined;
const hues = new Map([['coder', '#f00']]);

describe('context chart', () => {
  it('renders nothing when no run has 3 calls that record input tokens', () => {
    const e = runEvent('a', 'two', run('coder', [1, 2].map((n, i) => call(i, i + 1, { inputTokens: n }))));
    expect(renderToStaticMarkup(createElement(ContextChart, { events: [e], hues, onPick: noop }))).toBe('');
  });

  it('counts the runs with 3 calls or more and names the largest share from the cache', () => {
    const big = runEvent('big', 'big run', run('coder', [1000, 2000, 5000].map((n, i) => call(i, i + 1, { inputTokens: n })), { inputTokens: 1000, cachedTokens: 850 }));
    const small = runEvent('small', 'small run', run('coder', [1, 2, 3].map((n, i) => call(i, i + 1, { inputTokens: n }))));
    const html = renderToStaticMarkup(createElement(ContextChart, { events: [small, big], hues, onPick: noop }));
    expect(html).toContain('Tokens sent at each call, for the 2 runs with 3 calls or more. In the largest, 85% came from the cache.');
    expect(html).toContain('first call');
    expect(html).toContain('call 3');
  });

  it('tips the largest last call with its agent, title and the calls it had', () => {
    const big = runEvent('big', 'big run', run('coder', [1000, 2000, 46000].map((n, i) => call(i, i + 1, { inputTokens: n }))));
    const more = runEvent('more', 'more', run('coder', [1, 2, 3].map((n, i) => call(i, i + 1, { inputTokens: n }))));
    const html = renderToStaticMarkup(createElement(ContextChart, { events: [more, big], hues, onPick: noop }));
    expect(html).toContain('data-tip="coder, big run: 46k tokens at the last of 3 calls"');
    expect(html).toContain('big run 46k');
  });

  it('writes the name of the largest run above its line end, inside the chart', () => {
    const big = runEvent('big', 'big run', run('coder', [1000, 2000, 46000].map((n, i) => call(i, i + 1, { inputTokens: n }))));
    const more = runEvent('more', 'more', run('coder', [1, 2, 3].map((n, i) => call(i, i + 1, { inputTokens: n }))));
    const html = renderToStaticMarkup(createElement(ContextChart, { events: [more, big], hues, onPick: noop }));
    const lineEnd = Number(html.match(/<polyline points="[^"]*? [^ ,"]*,([\d.]+)"/)?.[1]);
    const labelY = Number(html.match(/<text x="[^"]*" y="([\d.]+)"[^>]*>big run 46k<\/text>/)?.[1]);
    expect(labelY).not.toBe(lineEnd);
    expect(labelY).toBeLessThan(lineEnd);
    expect(labelY).toBeGreaterThanOrEqual(0);
    expect(labelY).toBeLessThanOrEqual(270);
  });

  it('shows only the 40 largest runs when there are more than 40', () => {
    const events = Array.from({ length: 41 }, (_, k) =>
      runEvent(`r${k}`, `run ${k}`, run('coder', [1, 2, 3].map((n, i) => call(i, i + 1, { inputTokens: n * (k + 1) })))),
    );
    const html = renderToStaticMarkup(createElement(ContextChart, { events, hues, onPick: noop }));
    expect(html).toContain('the 40 largest of 41 runs');
    expect(html.match(/class="mark pick"/g)?.length).toBe(40);
  });
});

describe('speed chart', () => {
  it('renders nothing when no call has a rate', () => {
    const e = runEvent('a', 'a', run('coder', [call(0, 400, { outputTokens: 300 })], { model: 'opus' }));
    expect(renderToStaticMarkup(createElement(SpeedChart, { events: [e], hues, onPick: noop }))).toBe('');
  });

  it('tips each call with its agent and tokens a second', () => {
    const e = runEvent('a', 'a', run('coder', [call(0, 1000, { outputTokens: 211 })], { model: 'opus' }));
    const html = renderToStaticMarkup(createElement(SpeedChart, { events: [e], hues, onPick: noop }));
    expect(html).toContain('data-tip="coder: 211 tokens a second"');
    expect(html).toContain('opus');
    expect(html).toContain('How fast was each model?');
  });

  it('draws a model with more than 60 calls as one row with its usual rate', () => {
    const steps = Array.from({ length: 61 }, (_, i) => call(i, i + 1000, { outputTokens: 211 }));
    const e = runEvent('a', 'a', run('coder', steps, { model: 'opus' }));
    const html = renderToStaticMarkup(createElement(SpeedChart, { events: [e], hues, onPick: noop }));
    expect(html).toContain('data-tip="opus: usually 211 tokens a second, over 61 calls"');
    expect(html).not.toContain('data-tip="coder: 211 tokens a second"');
  });

  it('draws a band from the slowest to the fastest tenth for a model with more than 60 calls', () => {
    const steps = Array.from({ length: 61 }, (_, i) => call(i, i + 1000, { outputTokens: 100 + i }));
    const e = runEvent('a', 'a', run('coder', steps, { model: 'opus' }));
    const html = renderToStaticMarkup(createElement(SpeedChart, { events: [e], hues, onPick: noop }));
    expect(html).toContain('One dot for each call, or a band with eight calls in ten when they are many; the line is the middle value.');
    expect(html).toContain('height="14" fill="var(--dim)" opacity="0.45"');
  });

  it('says how many models it leaves out when there are more than 5', () => {
    const events = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((m) =>
      runEvent(m, m, run('coder', [call(0, 1000, { outputTokens: 211 })], { model: m })),
    );
    const html = renderToStaticMarkup(createElement(SpeedChart, { events, hues, onPick: noop }));
    expect(html).toContain('The first 5 of 7 models.');
    expect(html.match(/>[a-g]<\/text>/g)?.length).toBe(5);
  });

  it('adds no count to the note when all the models fit in the chart', () => {
    const events = ['a', 'b', 'c', 'd', 'e'].map((m) =>
      runEvent(m, m, run('coder', [call(0, 1000, { outputTokens: 211 })], { model: m })),
    );
    const html = renderToStaticMarkup(createElement(SpeedChart, { events, hues, onPick: noop }));
    expect(html).not.toContain('models.');
  });

  it('puts the model name over its line, so a long name starts at the left edge', () => {
    const e = runEvent('a', 'a', run('coder', [call(0, 1000, { outputTokens: 211 })], { model: 'a-very-long-model-name' }));
    const html = renderToStaticMarkup(createElement(SpeedChart, { events: [e], hues, onPick: noop }));
    expect(html).toContain('<text x="8" y="16"');
    expect(html).toContain('>a-very-long-model-name</text>');
  });
});
