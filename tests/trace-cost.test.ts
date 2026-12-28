import { describe, expect, it } from 'vitest';
import type { TraceEvent, TracePhase, TraceRun, TraceStep } from '../src/core/trace';
import { agentHues, costLegend, modelRows, phaseCosts, runDots } from '../src/app/trace/costRows';

const MIN = 60e3;

function run(over: Partial<TraceRun> = {}): TraceRun {
  return { agent: 'coder', calls: 0, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...over };
}

function runEvent(id: string, start: number, end: number, r: Partial<TraceRun> = {}, failed = false): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title: `title ${id}`, start, end, failed, run: run(r) };
}

function phase(name: string, events: TraceEvent[]): TracePhase {
  return { name, kind: 'work', events };
}

describe('agent hues', () => {
  it('gives the five costliest agents the hues in order and the rest grey', () => {
    const costs: Record<string, number> = { a: 6, b: 5, c: 4, d: 3, e: 2, f: 1 };
    const events = Object.entries(costs).map(([agent, cost], i) => runEvent(agent, 0, MIN * i, { agent, cost }));
    const hues = agentHues(events);
    expect(hues.get('a')).toBe('var(--cost-orange)');
    expect(hues.get('e')).toBe('var(--cost-yellow)');
    expect(hues.get('f')).toBe('var(--dim)');
  });

  it('gives the five costliest agents five colours that differ in hue', () => {
    const events = ['a', 'b', 'c', 'd', 'e'].map((agent, i) => runEvent(agent, 0, MIN, { agent, cost: 5 - i }));
    const hues = agentHues(events);
    const top = ['a', 'b', 'c', 'd', 'e'].map((agent) => hues.get(agent));
    expect(top).toEqual([
      'var(--cost-orange)',
      'var(--cost-cyan)',
      'var(--cost-pink)',
      'var(--cost-violet)',
      'var(--cost-yellow)',
    ]);
    expect(new Set(top).size).toBe(5);
  });

  it('ranks agents by their total cost over the whole job, not by one run', () => {
    const events = [
      runEvent('1', 0, MIN, { agent: 'big', cost: 1 }),
      runEvent('2', 0, MIN, { agent: 'steady', cost: 0.6 }),
      runEvent('3', 0, MIN, { agent: 'steady', cost: 0.6 }),
    ];
    const hues = agentHues(events);
    expect(hues.get('steady')).toBe('var(--cost-orange)');
    expect(hues.get('big')).toBe('var(--cost-cyan)');
  });

  it('names the agents in the legend and adds grey only when some agent is beyond five', () => {
    const six = Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map((agent, i) => [agent, 6 - i]));
    const withRest = costLegend(agentHues(Object.entries(six).map(([agent, cost]) => runEvent(agent, 0, MIN, { agent, cost }))));
    expect(withRest.at(-1)).toEqual(['var(--dim)', 'other agents']);
    expect(withRest).toHaveLength(6);

    const few = costLegend(agentHues([runEvent('x', 0, MIN, { agent: 'coder', cost: 1 })]));
    expect(few).toEqual([['var(--cost-orange)', 'coder']]);
  });
});

describe('phase costs', () => {
  it('splits each phase by agent and leaves out runs with an unknown cost', () => {
    const coder = runEvent('1', 0, MIN, { agent: 'coder', cost: 0.25 });
    const other = runEvent('2', 0, MIN, { agent: 'reviewer', cost: 0.5 });
    const unknown = runEvent('3', 0, MIN, { agent: 'coder' });
    const hues = agentHues([coder, other, unknown]);
    const [row] = phaseCosts([phase('Work', [coder, other, unknown])], hues);
    expect(row.total).toBeCloseTo(0.75);
    expect(row.parts.map((p) => p.value)).toEqual([0.25, 0.5]);
    expect(row.parts[0].tip).toBe('Work, coder: $0.250');
  });
});

describe('model rows', () => {
  it('counts runs, sums known costs and reports the cached share of input tokens', () => {
    const events = [
      runEvent('1', 0, 2 * MIN, { model: 'm1', cost: 1, inputTokens: 100, cachedTokens: 40 }),
      runEvent('2', 0, 2 * MIN, { model: 'm1', inputTokens: 100, cachedTokens: 60 }),
      runEvent('3', 0, MIN, { model: 'm2' }),
    ];
    const rows = modelRows(events);
    expect(rows).toEqual([
      { model: 'm1', runs: 2, cost: 1, unknown: 1, time: 2 * MIN, cached: 0.5 },
      { model: 'm2', runs: 1, cost: undefined, unknown: 1, time: MIN, cached: undefined },
    ]);
  });

  it('counts the cached share only over runs that record both input and cached tokens', () => {
    const rows = modelRows([
      runEvent('1', 0, MIN, { model: 'm1', cost: 1, inputTokens: 100, cachedTokens: 40 }),
      runEvent('2', 0, MIN, { model: 'm1', inputTokens: 100 }),
    ]);
    expect(rows[0].cached).toBe(0.4);
  });

  it('leaves the cached share unknown when no run records cached tokens', () => {
    const rows = modelRows([runEvent('1', 0, MIN, { model: 'm1', inputTokens: 100 })]);
    expect(rows[0].cached).toBeUndefined();
  });

  it('reports no unknown runs for a model whose every run has a known cost', () => {
    const rows = modelRows([
      runEvent('1', 0, MIN, { model: 'm1', cost: 0.25 }),
      runEvent('2', 0, MIN, { model: 'm1', cost: 0.5 }),
    ]);
    expect(rows).toEqual([{ model: 'm1', runs: 2, cost: 0.75, unknown: 0, time: MIN, cached: undefined }]);
  });
});

describe('run dots', () => {
  it('draws only runs with a known cost, in minutes against cost', () => {
    const events = [runEvent('a', 0, 3 * MIN, { agent: 'coder', cost: 0.2 }), runEvent('b', 0, MIN, { agent: 'coder' })];
    const dots = runDots(events, agentHues(events));
    expect(dots).toHaveLength(1);
    expect(dots[0]).toMatchObject({ agent: 'coder', ms: 3 * MIN, cost: 0.2, color: 'var(--cost-orange)' });
  });

  it('counts the cost of the calls cut at their output limit, never more than the run cost', () => {
    const call = (cost: number, limited: boolean): TraceStep => ({
      kind: 'call',
      name: 'model',
      failed: false,
      start: 0,
      end: 1,
      tone: 'read',
      cut: false,
      cost,
      limited,
    });
    const events = [
      runEvent('a', 0, MIN, { cost: 0.2, steps: [call(0.05, true), call(0.1, false)] }),
      runEvent('b', 0, MIN, { cost: 0.1, steps: [call(0.3, true)] }),
    ];
    expect(runDots(events, agentHues(events)).map((d) => d.cut)).toEqual([0.05, 0.1]);
  });
});
