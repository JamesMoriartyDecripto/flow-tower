import { createElement as h } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TraceEvent, TracePhase } from '../src/core/trace';
import { TimeChart } from '../src/app/trace/board/TimeChart';
import { layoutOf, placeTicks, spendPoints } from '../src/app/trace/board/timeLayout';
import type { Lane } from '../src/app/trace/barModel';
import type { SpendStep } from '../src/app/trace/chartRows';

const MIN = 60e3;

function run(agent: string, start: number, end: number, extra: Partial<TraceEvent> = {}, cost?: number): TraceEvent {
  return { start, end, title: `${agent} work`, who: agent, run: { agent, cost, findings: [] }, ...extra } as TraceEvent;
}

function phase(name: string, events: TraceEvent[]): TracePhase {
  return { name, events } as TracePhase;
}

const hues = new Map([['coder', '#4af']]);

describe('time chart', () => {
  it('titles the chart and gives its plain-language note', () => {
    const events = [run('coder', 0, MIN, {}, 0.5)];
    const html = renderToStaticMarkup(h(TimeChart, { phases: [phase('build', events)], hues, onPick: () => {} }));
    expect(html).toContain('What happened, and what held it up?');
    expect(html).toContain('agents worked 1 min');
  });

  it('draws one button per run with its cost in the name', () => {
    const events = [run('coder', 0, MIN, {}, 0.5), run('coder', MIN, 2 * MIN, {}, 1.25)];
    const html = renderToStaticMarkup(h(TimeChart, { phases: [phase('build', events)], hues, onPick: () => {} }));
    expect(html.match(/role="button"/g)?.length).toBeGreaterThanOrEqual(2);
    expect(html).toContain('$0.500');
    expect(html).toContain('$1.250');
  });

  it('says a failed run did not finish', () => {
    const events = [run('coder', 0, MIN, { failed: true }, 0.5)];
    const html = renderToStaticMarkup(h(TimeChart, { phases: [phase('build', events)], hues, onPick: () => {} }));
    expect(html).toContain('did not finish');
  });

  it('writes the text of a failed run in white, so it reads on the dark bar', () => {
    const events = [run('coder', 0, MIN, { failed: true }, 0.5)];
    const html = renderToStaticMarkup(h(TimeChart, { phases: [phase('build', events)], hues, onPick: () => {} }));
    expect(html).toContain('fill="var(--white)">did not finish</text>');
  });

  it('draws no money when no cost is known', () => {
    const events = [run('coder', 0, MIN)];
    const html = renderToStaticMarkup(h(TimeChart, { phases: [phase('build', events)], hues, onPick: () => {} }));
    expect(html).not.toContain('Money spent so far');
  });

  it('draws nothing at all with no run', () => {
    const html = renderToStaticMarkup(h(TimeChart, { phases: [phase('build', [])], hues, onPick: () => {} }));
    expect(html).toBe('');
  });
});

describe('time chart automatic checks', () => {
  const check = (id: string, failed: boolean): TraceEvent =>
    ({ id, kind: 'check', start: 0, end: 10e3, title: 'lint', who: 'script', failed }) as TraceEvent;

  it('draws two checks that start together, before any run, and names a failed one in the key', () => {
    const events = [check('c1', false), check('c2', true), run('coder', MIN, 2 * MIN, {}, 0.5)];
    const html = renderToStaticMarkup(h(TimeChart, { phases: [phase('build', events)], hues, onPick: () => {} }));
    expect(html.match(/data-tip="Automatic check: (passed|failed)/g)).toEqual(['data-tip="Automatic check: passed', 'data-tip="Automatic check: failed']);
    expect(html).toContain('failed check');
  });
});

describe('time chart layout', () => {
  const lane = (n: number): Lane => ({ track: 'coder', row: new Map(), n });

  it('gives a one-row lane the single-row height, with no money rows when no cost is known', () => {
    expect(layoutOf([lane(1)], false)).toEqual({ tops: [40], lanesBottom: 72, moneyTop: 114, axisY: 88, height: 94 });
  });

  it('adds the money rows under a one-row lane when a cost is known', () => {
    expect(layoutOf([lane(1)], true)).toEqual({ tops: [40], lanesBottom: 72, moneyTop: 114, axisY: 220, height: 226 });
  });

  it('gives a three-row lane fifteen pixels per row, with no money rows when no cost is known', () => {
    expect(layoutOf([lane(3)], false)).toEqual({ tops: [40], lanesBottom: 85, moneyTop: 127, axisY: 101, height: 107 });
  });

  it('adds the money rows under a three-row lane when a cost is known', () => {
    expect(layoutOf([lane(3)], true)).toEqual({ tops: [40], lanesBottom: 85, moneyTop: 127, axisY: 233, height: 239 });
  });

  it('pulls a tick label that would run past the left edge to start at its tick', () => {
    expect(placeTicks([{ x: 2, text: '10:00' }], 300)).toEqual([{ x: 2, text: '10:00', anchor: 'start' }]);
  });

  it('pulls a tick label that would run past the right edge to end at its tick', () => {
    expect(placeTicks([{ x: 298, text: '10:00' }], 300)).toEqual([{ x: 298, text: '10:00', anchor: 'end' }]);
  });

  it('leaves out a tick label that would touch the one before it, and keeps one clear of it', () => {
    expect(
      placeTicks(
        [
          { x: 100, text: '10:00' },
          { x: 110, text: '10:01' },
          { x: 200, text: '10:02' },
        ],
        300,
      ),
    ).toEqual([
      { x: 100, text: '10:00', anchor: 'middle' },
      { x: 200, text: '10:02', anchor: 'middle' },
    ]);
  });

  it('draws the money line flat at zero when nothing was spent', () => {
    const steps: SpendStep[] = [];
    expect(spendPoints(steps)).toEqual([
      [0, 0],
      [1, 0],
    ]);
  });

  it('steps the money line up at each spend and holds it to the end', () => {
    const steps = [
      { event: {} as SpendStep['event'], x: 0.25, total: 0.5 },
      { event: {} as SpendStep['event'], x: 0.75, total: 1.25 },
    ];
    expect(spendPoints(steps)).toEqual([
      [0, 0],
      [0.25, 0],
      [0.25, 0.5],
      [0.75, 0.5],
      [0.75, 1.25],
      [1, 1.25],
    ]);
  });
});
