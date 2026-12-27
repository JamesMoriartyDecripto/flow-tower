import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import type { TraceEvent, TraceFinding, TraceJob, TraceRun } from '../src/core/trace';
// The store reads location when it loads, so stub it before Analysis imports it.
vi.stubGlobal('location', { search: '' });
const { AnalysisPanel } = await import('../src/app/trace/Analysis');
import { niceMax } from '../src/app/trace/chartParts';
import { phaseTimes, spendSteps } from '../src/app/trace/chartRows';
import { axis } from '../src/app/trace/time';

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
  const events = job.phases.flatMap((p) => p.events);
  return renderToStaticMarkup(
    createElement(AnalysisPanel, {
      job,
      focused,
      time: axis(events),
      range: [0, 1],
      onOpen: () => undefined,
      onPick: () => undefined,
      tower: undefined,
      onNode: () => undefined,
    }),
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

describe('phaseTimes', () => {
  it('gives each phase its span and the part a model was working', () => {
    const plan = { name: 'Plan', kind: 'plan' as const, events: [event('p', 0, 2 * MIN)] };
    const work = {
      name: 'Work',
      kind: 'work' as const,
      events: [event('a', 0, 4 * MIN, { run: run('coder') }), event('b', 6 * MIN, 10 * MIN, { who: 'script' })],
    };
    expect(phaseTimes([plan, work])).toEqual([
      { name: 'Plan', total: 2 * MIN, working: 0 },
      { name: 'Work', total: 10 * MIN, working: 4 * MIN },
    ]);
  });

  it('drops a phase with no time in it', () => {
    const empty = { name: 'Gate', kind: 'review' as const, events: [event('g', MIN, MIN)] };
    expect(phaseTimes([empty])).toEqual([]);
  });
});

describe('spendSteps', () => {
  it('runs the cost total in order of the end of each run, skipping events with no run', () => {
    const second = event('b', 5 * MIN, 8 * MIN, { run: run('coder', { cost: 0.5 }) });
    const first = event('a', 0, 2 * MIN, { run: run('coder', { cost: 0.25 }) });
    const script = event('s', 0, 9 * MIN, { who: 'script' });
    const steps = spendSteps([second, script, first], axis([first, second]), [0, 1]);
    expect(steps.map((s) => s.event.id)).toEqual(['a', 'b']);
    expect(steps.map((s) => s.total)).toEqual([0.25, 0.75]);
  });

  it('places each run on the range and clamps one that ends outside it', () => {
    const early = event('a', 0, 2 * MIN, { run: run('coder', { cost: 1 }) });
    const late = event('b', 8 * MIN, 10 * MIN, { run: run('coder', { cost: 1 }) });
    const time = axis([early, late]);
    const steps = spendSteps([early, late], time, [0, 0.5]);
    expect(steps.map((s) => s.x)).toEqual([time.x(2 * MIN) / 0.5, 1]);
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

  it('writes the Answers heading once, and no separate stands-out or went-wrong section', () => {
    const html = render(jobWith(events), events);
    expect(html.split('<h1>Answers</h1>').length - 1).toBe(1);
    expect(html).not.toContain('<h1>What stands out</h1>');
    expect(html).not.toContain('<h1>What went wrong, and when?</h1>');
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

  it('offers a Time section with its phase table', () => {
    const html = render(jobWith(events), events);
    expect(html).toContain('Where did the time go?');
    expect(html).toContain('How did the spend grow?');
  });

  it('writes the clock time of the start and of the end of the range under the spend chart', () => {
    const html = render(jobWith(events), events);
    const start = new Date(0).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    expect(html).toContain(`>${start}</text>`);
  });

  it('shows how the review objections ended, and says which ones have no recorded outcome', () => {
    const finding = (id: string, over: Partial<TraceFinding>) => ({ id, severity: 'high' as const, what: id, ...over });
    const review = event('r', MIN, 2 * MIN, {
      phase: 1,
      run: run('reviewer', {
        verdict: 'changes',
        findings: [finding('f1', { outcome: 'fixed' }), finding('f2', { severity: 'low' })],
      }),
    });
    const job: TraceJob = {
      id: 'job',
      source: 'squad',
      phases: [
        { name: 'Work', kind: 'work', events: [events[0]] },
        { name: 'Review 1', kind: 'review', events: [review] },
      ],
    };
    const html = render(job, [events[0], review]);
    expect(html).toContain('Did the reviews converge?');
    expect(html).toContain('Review 1 · reviewer: asked for changes');
    expect(html).toContain('How did the objections end?');
    expect(html).toContain('Of 2 objections in these reviews.');
    expect(html).toContain('no outcome recorded');
  });

  it('leaves out the Reviews section when no review ran in range', () => {
    const html = render(jobWith(events), events);
    expect(html).not.toContain('Did the reviews converge?');
    expect(html).not.toContain('How did the objections end?');
  });

  it('says nothing went wrong when every run finished cleanly', () => {
    const clean = event('a', 0, MIN, { run: run('coder') });
    expect(render(jobWith([clean]), [clean])).toContain('<h2>What went well, and what went wrong?</h2><p>Fixed rules over the data, no model involved. Click one to select its events.</p><h3>Went well</h3><p>Nothing by these rules.</p><h3>Went wrong</h3><p>Nothing by these rules.</p>');
  });
});
