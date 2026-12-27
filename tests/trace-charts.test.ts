import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import type { TraceEvent, TraceJob, TraceRun } from '../src/core/trace';
import { AnalysisPanel } from '../src/app/trace/Analysis';
import { niceMax } from '../src/app/trace/chartParts';

const MIN = 60e3;

function run(agent: string, over: Partial<TraceRun> = {}): TraceRun {
  return { agent, calls: 0, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...over };
}

function event(id: string, start: number, end: number, over: Partial<TraceEvent> = {}): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title: `title ${id}`, start, end, failed: false, ...over };
}

function jobWith(events: TraceEvent[]): TraceJob {
  return { id: 'job', source: 'squad', phases: [{ name: 'Work', kind: 'work', events }] };
}

function render(job: TraceJob, focused: TraceEvent[]): string {
  return renderToStaticMarkup(
    createElement(AnalysisPanel, { job, focused, onOpen: () => undefined, onPick: () => undefined }),
  );
}

describe('niceMax', () => {
  it('rounds up to 1, 2 or 5 times a power of ten', () => {
    expect(niceMax(0.7)).toBe(1);
    expect(niceMax(1.4)).toBe(2);
    expect(niceMax(3)).toBe(5);
    expect(niceMax(7)).toBe(10);
    expect(niceMax(120)).toBe(200);
  });

  it('keeps a value that is already nice, and gives 1 for zero', () => {
    expect(niceMax(5)).toBe(5);
    expect(niceMax(0)).toBe(1);
  });
});

describe('AnalysisPanel', () => {
  const events = [
    event('a', 0, 10 * MIN, { run: run('coder') }),
    event('b', 10 * MIN, 20 * MIN, { run: run('reviewer') }),
    event('c', 20 * MIN, 30 * MIN, { run: run('coder') }),
  ];

  it('shows the overview, and the count of the events in range out of all', () => {
    const html = render(jobWith(events), events);
    expect(html).toContain('In this range');
    expect(html).toContain('3 of 3 events');
  });

  it('counts only the events in range, so the cards follow the bar', () => {
    const html = render(jobWith(events), [events[1]]);
    expect(html).toContain('1 of 3 events');
    expect(html).toContain('Model runs');
  });

  it('says so, and draws no card, when no model ran in range', () => {
    const script = event('s', 0, MIN, { who: 'script', kind: 'check' });
    const html = render(jobWith([script]), [script]);
    expect(html).toContain('No model runs in this range.');
    expect(html).not.toContain('In this range');
  });

  it('lists a failed run among what went wrong', () => {
    const failed = event('b', MIN, 2 * MIN, { run: run('coder'), failed: true });
    const html = render(jobWith([failed]), [failed]);
    expect(html).toContain('did not finish');
    expect(html).not.toContain('No run went wrong in this range.');
  });

  it('says nothing went wrong when every run finished cleanly', () => {
    const clean = event('a', 0, MIN, { run: run('coder') });
    expect(render(jobWith([clean]), [clean])).toContain('No run went wrong in this range.');
  });
});
