import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import type { TraceEvent, TraceFinding, TraceJob, TraceRun } from '../src/core/trace';
// The store reads location when it loads, so stub it before Analysis imports it.
vi.stubGlobal('location', { search: '' });
const { AnalysisPanel } = await import('../src/app/trace/Analysis');
import { niceMax } from '../src/app/trace/chartParts';
import { decisionsByAgent, objectionGrid, phaseTimes, reviewRounds, spendSteps } from '../src/app/trace/chartRows';
import type { TimeAxis } from '../src/app/trace/time';
import type { Comparison } from '../src/app/trace/normal';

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

function render(job: TraceJob, focused: TraceEvent[], comparison?: Comparison): string {
  return renderToStaticMarkup(
    createElement(AnalysisPanel, {
      job,
      focused,
      picked: [],
      comparison,
      onOpen: () => undefined,
      onPick: () => undefined,
      onTrace: () => undefined,
      onClear: () => undefined,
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

describe('reviewRounds', () => {
  it('counts a round cost, its lost answers and its objections, fixed first then by severity', () => {
    const finding = (id: string, over: Partial<TraceFinding>) => ({ id, severity: 'high' as const, what: id, ...over });
    const low = event('low', 0, MIN, {
      run: run('reviewer', { verdict: 'changes', cost: 0.25, findings: [finding('l', { severity: 'low' })] }),
    });
    const fixed = event('fixed', 0, MIN, {
      run: run('reviewer', { verdict: 'changes', cost: 0.5, findings: [finding('f', { severity: 'low', outcome: 'fixed' })] }),
    });
    const lost = event('lost', 0, MIN, { failed: true, run: run('reviewer', { cost: 0.125 }) });
    const phase = { name: 'Review 1', kind: 'review' as const, events: [low, fixed, lost] };
    expect(reviewRounds([phase])).toEqual([
      {
        name: 'Review 1',
        runs: [low, fixed],
        severity: { high: 0, medium: 0, low: 2 },
        cost: { known: 0.875, unknown: 0 },
        lost: 1,
        objections: [
          { finding: finding('f', { severity: 'low', outcome: 'fixed' }), event: fixed },
          { finding: finding('l', { severity: 'low' }), event: low },
        ],
      },
    ]);
  });

  it('keeps a review phase whose runs all failed as a round with no verdict', () => {
    const failed = event('failed', 0, MIN, { failed: true, run: run('reviewer') });
    const phase = { name: 'Review 2', kind: 'review' as const, events: [failed] };
    expect(reviewRounds([phase])).toEqual([
      { name: 'Review 2', runs: [], severity: { high: 0, medium: 0, low: 0 }, cost: { known: undefined, unknown: 1 }, lost: 1, objections: [] },
    ]);
  });
});

describe('spendSteps', () => {
  const axis: TimeAxis = { gaps: [], x: (t) => t, t: (x) => x };
  const range: [number, number] = [0, 100];

  it('gives the model runs in order of their end, with the running cost', () => {
    const late = event('late', 0, 30, { run: run('coder', { cost: 0.5 }) });
    const script = event('script', 0, 20, { who: 'script' });
    const early = event('early', 0, 10, { run: run('coder', { cost: 0.25 }) });
    expect(spendSteps([late, script, early], axis, range)).toEqual([
      { event: early, x: 0.1, total: 0.25 },
      { event: late, x: 0.3, total: 0.75 },
    ]);
  });

  it('keeps a run past the range at the right edge', () => {
    const past = event('past', 0, 150, { run: run('coder', { cost: 1 }) });
    expect(spendSteps([past], axis, range)).toEqual([{ event: past, x: 1, total: 1 }]);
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

describe('objectionGrid and decisionsByAgent', () => {
  const finding = (id: string, over: Partial<TraceFinding>) => ({ id, severity: 'high' as const, what: id, ...over });

  it('files each objection under its severity and outcome, with the runs that raised it', () => {
    const coder = event('c', 0, MIN, {
      run: run('coder', {
        findings: [finding('a', { outcome: 'fixed' }), finding('b', { severity: 'low', outcome: 'postponed' }), finding('c', { severity: 'medium' })],
      }),
    });
    const grid = objectionGrid([coder]);
    expect(grid.high.fixed).toEqual({ count: 1, runs: [coder] });
    expect(grid.high.unknown.count).toBe(0);
    expect(grid.medium.unknown).toEqual({ count: 1, runs: [coder] });
    expect(grid.low.postponed).toEqual({ count: 1, runs: [coder] });
    expect(grid.low.dropped.count).toBe(0);
  });

  it('gives an agent with no decided objection zero decided, and counts only fixed or dropped as decided', () => {
    const coder = event('c', 0, MIN, { run: run('coder', { findings: [finding('a', { outcome: 'fixed' }), finding('b', { outcome: 'dropped' })] }) });
    const reviewer = event('r', MIN, 2 * MIN, { run: run('reviewer', { findings: [finding('c', { outcome: 'postponed' })] }) });
    expect(decisionsByAgent([coder, reviewer])).toEqual([
      { agent: 'coder', decided: 2, fixed: 1 },
      { agent: 'reviewer', decided: 0, fixed: 0 },
    ]);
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

  it('offers a Time section with its phase table, and no spend chart', () => {
    const html = render(jobWith(events), events);
    expect(html).toContain('Where did the time go?');
    expect(html).not.toContain('How did the spend grow?');
  });

  it('folds each of Time, Reviews, Work and Cost into a closed details named after it', () => {
    const priced = events.map((e) => event(e.id, e.start, e.end, { run: run(e.run?.agent ?? 'coder', { cost: 0.5 }) }));
    const html = render(jobWith(priced), priced);
    expect(html).toContain('<summary><span class="fold-name">Time</span><span class="dim">where the time went</span></summary>');
    expect(html).toContain('<summary><span class="fold-name">Cost</span><span class="dim">by phase, model and run</span></summary>');
    expect(html).not.toContain('<h1>Time</h1>');
  });

  it('anchors the first time tick at the axis and the last at the right border', () => {
    const priced = events.map((e) => event(e.id, e.start, e.end, { run: run(e.run?.agent ?? 'coder', { cost: 0.5 }) }));
    const html = render(jobWith(priced), priced);
    expect(html).toMatch(/text-anchor="start"[^>]*>0 min</);
    expect(html).toMatch(/text-anchor="end"[^>]*>10 min</);
    expect(html).not.toMatch(/text-anchor="middle"[^>]*>(0|10) min</);
  });

  it('draws no Cost section when no run records a cost', () => {
    const html = render(jobWith(events), events);
    expect(html).not.toContain('fold-name">Cost</span>');
  });

  it('draws no Work or Reviews section when the range has no files, tools, checks or reviews', () => {
    const html = render(jobWith(events), events);
    expect(html).not.toContain('fold-name">Work</span>');
    expect(html).not.toContain('fold-name">Reviews</span>');
    expect(html).not.toContain('Which files kept coming back?');
    expect(html).not.toContain('Who used which tools?');
    expect(html).not.toContain('Did the checks pass?');
  });

  it('draws the Work section and its files card when a run edited a file', () => {
    const edit = event('e', 0, MIN, { run: run('coder', { files: ['src/a.ts'] }) });
    const html = render(jobWith([edit]), [edit]);
    expect(html).toContain('fold-name">Work</span>');
    expect(html).toContain('Which files kept coming back?');
    expect(html).toContain('Files that runs edited, or that an objection names.');
  });

  it('says how long a model was at work, and the longest pause', () => {
    const early = event('a', 0, 10 * MIN, { run: run('coder') });
    const late = event('b', 30 * MIN, 40 * MIN, { run: run('coder') });
    const html = render(jobWith([early, late]), [early, late]);
    expect(html).toContain('20 min with a model at work. The longest pause was 20 min.');
    expect(html).not.toContain('of the time from start to end');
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
    expect(html).toContain('Did the objections go down?');
    expect(html).toContain('Objections in each review, by how serious they are.');
    expect(html).not.toContain('converge');
    expect(html).toContain('<td>reviewer: asked for changes</td>');
    expect(html).toContain('How did the objections end?');
    expect(html).toContain('Of 2 objections in these reviews.');
    expect(html).toContain('no outcome recorded');
  });

  it('counts each objection in its severity and outcome cell, and in the agent who was right', () => {
    const finding = (id: string, over: Partial<TraceFinding>) => ({ id, severity: 'high' as const, what: id, ...over });
    const review = event('r', MIN, 2 * MIN, {
      phase: 1,
      run: run('reviewer', {
        verdict: 'changes',
        findings: [
          finding('f1', { outcome: 'fixed' }),
          finding('f2', { severity: 'medium', outcome: 'dropped' }),
          finding('f3', { severity: 'low', outcome: 'postponed' }),
          finding('f4', {}),
        ],
      }),
    });
    const html = render(jobWith([events[0], review]), [events[0], review]);
    expect(html).toContain('<th>postponed</th>');
    expect(html).toContain('<th>no outcome recorded</th>');
    expect(html).toContain('<th>Total</th>');
    expect(html).toContain('Who was right?');
    expect(html).toContain('1 of 2');
    expect(html).toContain('few cases');
  });

  it('gives a click target only to a cell with an objection, and dims an empty one', () => {
    const finding = (id: string, over: Partial<TraceFinding>) => ({ id, severity: 'high' as const, what: id, ...over });
    const review = event('r', MIN, 2 * MIN, {
      phase: 1,
      run: run('reviewer', { verdict: 'changes', findings: [finding('f1', { outcome: 'fixed' })] }),
    });
    const html = render(jobWith([review]), [review]);
    expect(html.split('class="objection-cell"').length - 1).toBe(1);
    expect(html).toContain('<td class="dim">0</td>');
  });

  it('leaves out the Reviews section when no review ran in range', () => {
    const html = render(jobWith(events), events);
    expect(html).not.toContain('Did the objections go down?');
    expect(html).not.toContain('How did the objections end?');
  });

  it('shows the usual cost of the job in Is this normal? when a comparison is given', () => {
    const comparison: Comparison = {
      earlier: 3,
      rows: [{ name: 'Cost', now: '$4.00', usual: '$2.00', ratio: 2, word: 'more than usual' }],
    };
    const html = render(jobWith(events), events, comparison);
    expect(html).toContain('<td>$2.00</td>');
    expect(html).toContain('more than usual');
  });

  it('says nothing went wrong when every run finished cleanly', () => {
    const clean = event('a', 0, MIN, { run: run('coder') });
    expect(render(jobWith([clean]), [clean])).toContain('<h2>What went well, and what went wrong?</h2><p>Fixed rules over the data, no model involved. Click one to select its events.</p><h3>Went well</h3><p>Nothing by these rules.</p><h3>Went wrong</h3><p>Nothing by these rules.</p>');
  });
});
