import { createElement as h } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TraceEvent, TracePhase } from '../src/core/trace';
import { TimeChart } from '../src/app/trace/board/TimeChart';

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
