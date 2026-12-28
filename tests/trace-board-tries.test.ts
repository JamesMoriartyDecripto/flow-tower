import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceRun, TraceStep } from '../src/core/trace';
import { cutCost, cutRuns, limitsOf, recordsLimits } from '../src/app/trace/board/tries';
import { TriesChart } from '../src/app/trace/board/TriesChart';

function call(start: number, extra: Partial<TraceStep> = {}): TraceStep {
  return { kind: 'call', name: 'call', failed: false, start, end: start + 1000, tone: 'read', cut: false, ...extra };
}

function run(agent: string, steps: TraceStep[]): TraceRun {
  return { agent, model: 'm', calls: steps.length, rebuilt: false, inputs: [], steps, files: [], findings: [] };
}

function runEvent(id: string, start: number, r: TraceRun, failed = false): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title: id, start, end: start + 1e5, failed, run: r };
}

describe('cut runs', () => {
  it('shows a run cut and tried again, with its tries in order and no loss', () => {
    const e = runEvent('a', 0, run('coder', [call(0, { outputTokens: 16000, limited: true }), call(2000, { outputTokens: 32000, limited: false })]));
    const [row] = cutRuns([e]);
    expect(row.event).toBe(e);
    expect(row.lost).toBe(false);
    expect(row.tries.map((t) => [t.tokens, t.cut])).toEqual([
      [16000, true],
      [32000, false],
    ]);
  });

  it('marks a cut run that failed as lost', () => {
    const e = runEvent('b', 0, run('coder', [call(0, { outputTokens: 16000, limited: true })]), true);
    expect(cutRuns([e])[0].lost).toBe(true);
  });

  it('leaves out a run with no call recorded as limited', () => {
    const e = runEvent('c', 0, run('coder', [call(0, { outputTokens: 900 })]));
    expect(cutRuns([e])).toEqual([]);
  });

  it('keeps the last 4 tries of a run with more', () => {
    const steps = [1, 2, 3, 4, 5].map((i) => call(i * 1000, { outputTokens: i * 100, limited: i === 1 }));
    const [row] = cutRuns([runEvent('d', 0, run('coder', steps))]);
    expect(row.tries.map((t) => t.tokens)).toEqual([200, 300, 400, 500]);
  });
});

describe('cut cost', () => {
  it('sums the known cost of cut calls and their share of all run cost', () => {
    const cut = runEvent('a', 0, { ...run('coder', [call(0, { limited: true, cost: 0.3 }), call(1000, { cost: 0.1 })]), cost: 0.4 });
    const other = runEvent('b', 0, { ...run('tester', [call(0, { cost: 0.6 })]), cost: 0.6 });
    const result = cutCost([cut, other]);
    expect(result.count).toBe(1);
    expect(result.cost).toBeCloseTo(0.3);
    expect(result.share).toBeCloseTo(0.3);
    expect(result.runs).toEqual([cut]);
    expect(result.lost).toBe(0);
  });

  it('takes the share over the run cost, counting a run with a cost and no calls', () => {
    const cut = runEvent('a', 0, { ...run('coder', [call(0, { limited: true, cost: 0.3 })]), cost: 0.3 });
    const noCalls = runEvent('b', 0, { ...run('tester', []), cost: 0.6 });
    const result = cutCost([cut, noCalls]);
    expect(result.cost).toBeCloseTo(0.3);
    expect(result.share).toBeCloseTo(1 / 3);
  });

  it('has no cost when no cut call has a known cost', () => {
    const cut = runEvent('a', 0, run('coder', [call(0, { limited: true })]));
    expect(cutCost([cut]).cost).toBeUndefined();
  });

  it('counts failed cut runs as lost', () => {
    const cut = runEvent('a', 0, run('coder', [call(0, { limited: true })]), true);
    expect(cutCost([cut]).lost).toBe(1);
  });
});

describe('tries chart', () => {
  const noPick = () => undefined;
  const hues = new Map([['coder', '#f00']]);

  it('draws at most 9 rows and says how many more runs there are', () => {
    const events = Array.from({ length: 12 }, (_, i) => runEvent(`r${i}`, i, run('coder', [call(0, { outputTokens: 900, limited: true })])));
    const html = renderToStaticMarkup(createElement(TriesChart, { events, phases: [], hues, onPick: noPick }));
    expect(html.match(/data-tip="coder, : /g)?.length).toBe(9);
    expect(html).toContain('and 3 more runs');
  });

  it('draws no card when no call was cut', () => {
    const events = [runEvent('a', 0, run('coder', [call(0, { limited: false })]))];
    expect(renderToStaticMarkup(createElement(TriesChart, { events, phases: [], hues, onPick: noPick }))).toBe('');
  });
});

describe('limits', () => {
  it('merges cut points within 2% of each other into one limit', () => {
    const rows = cutRuns([
      runEvent('a', 0, run('coder', [call(0, { outputTokens: 32000, limited: true }), call(1000, { outputTokens: 32500, limited: true })])),
      runEvent('b', 1, run('coder', [call(0, { outputTokens: 16000, limited: true })])),
    ]);
    expect(limitsOf(rows)).toEqual([16000, 32000]);
  });

  it('records limits only when some call says whether it was limited', () => {
    expect(recordsLimits([runEvent('a', 0, run('coder', [call(0)]))])).toBe(false);
    expect(recordsLimits([runEvent('a', 0, run('coder', [call(0, { limited: false })]))])).toBe(true);
  });
});
