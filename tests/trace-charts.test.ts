import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import type { TraceEvent, TraceFinding, TraceJob, TraceRun } from '../src/core/trace';
// The store reads location when it loads, so stub it before Analysis imports it.
vi.stubGlobal('location', { search: '' });
const { AnalysisPanel } = await import('../src/app/trace/Analysis');
import { niceMax } from '../src/app/trace/chartParts';
import { phaseTimes, reviewRounds, spendSteps } from '../src/app/trace/chartRows';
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
      onFile: () => undefined,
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

describe('AnalysisPanel', () => {
  const events = [
    event('a', 0, 10 * MIN, { run: run('coder') }),
    event('b', 10 * MIN, 20 * MIN, { run: run('reviewer') }),
    event('c', 20 * MIN, 30 * MIN, { run: run('coder') }),
  ];

  it('counts the events in range out of all, and the cards follow the bar', () => {
    expect(render(jobWith(events), events)).toContain('3 of 3 events');
    expect(render(jobWith(events), [events[1]])).toContain('1 of 3 events');
  });

  it('puts the parts in the order Time, Money, Reviews, Work, Models, then all the data', () => {
    const priced = events.map((e) => event(e.id, e.start, e.end, { run: run(e.run?.agent ?? 'coder', { cost: 0.5 }) }));
    const html = render(jobWith(priced), priced);
    const at = ['Time', 'Money', 'Reviews', 'Work', 'Models', 'All the data'].map((name) => html.indexOf(`aria-label="${name}"`));
    expect(at.every((pos) => pos > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it('puts the tools card before the files card in the Work part', () => {
    const tool = { kind: 'tool' as const, name: 'bash', failed: false, start: 0, end: MIN, tone: 'edit' as const, cut: false };
    const edit = event('e', 0, MIN, { run: run('coder', { files: ['src/a.ts'], steps: [tool] }) });
    const html = render(jobWith([edit]), [edit]);
    expect(html.indexOf('Which tools, and did they fail?')).toBeGreaterThan(html.indexOf('aria-label="Work"'));
    expect(html.indexOf('Which tools, and did they fail?')).toBeLessThan(html.indexOf('Which files kept coming back?'));
  });

  it('draws the read-again and went-well cards inside the board, before All the data', () => {
    const read = {
      kind: 'tool' as const,
      name: 'read_file',
      target: 'src/a.ts',
      failed: false,
      start: 0,
      end: MIN,
      tone: 'read' as const,
      cut: false,
    };
    const priced = events.map((e) => event(e.id, e.start, e.end, { run: run(e.run?.agent ?? 'coder', { cost: 0.5, steps: [read] }) }));
    const html = render(jobWith(priced), priced);
    const boardAt = html.indexOf('<div class="board">');
    const dataAt = html.indexOf('aria-label="All the data"');
    let depth = 0;
    let boardEnd = -1;
    for (const m of html.slice(boardAt).matchAll(/<div\b|<\/div>/g)) {
      depth += m[0] === '</div>' ? -1 : 1;
      if (depth === 0) {
        boardEnd = boardAt + (m.index ?? 0);
        break;
      }
    }
    for (const heading of ['What was read again and again?', 'What went well, and what went wrong?']) {
      const at = html.indexOf(heading);
      expect(at).toBeGreaterThan(boardAt);
      expect(at).toBeLessThan(boardEnd);
      expect(at).toBeLessThan(dataAt);
    }
  });

  it('draws no details fold and no table toggle', () => {
    const priced = events.map((e) => event(e.id, e.start, e.end, { run: run(e.run?.agent ?? 'coder', { cost: 0.5 }) }));
    const html = render(jobWith(priced), priced);
    expect(html).not.toContain('<details');
    expect(html).not.toContain('Show as a table');
  });

  it('draws no Money or Work jump button when the range has no cost, files, tools or checks', () => {
    const html = render(jobWith(events), events);
    expect(html).not.toMatch(/<button[^>]*>Money<\/button>/);
    expect(html).not.toMatch(/<button[^>]*>Work<\/button>/);
    expect(html).not.toContain('Which files kept coming back?');
    expect(html).not.toContain('Who used which tools?');
  });

  it('draws the Work part, its files card and its jump button when a run edited a file', () => {
    const edit = event('e', 0, MIN, { run: run('coder', { files: ['src/a.ts'] }) });
    const html = render(jobWith([edit]), [edit]);
    expect(html).toContain('aria-label="Work"');
    expect(html).toContain('Which files kept coming back?');
    expect(html).toMatch(/<button[^>]*>Work<\/button>/);
  });

  it('draws no Reviews jump button when no review ran in range', () => {
    const html = render(jobWith(events), events);
    expect(html).not.toMatch(/<button[^>]*>Reviews<\/button>/);
    expect(html).not.toContain('Did the objections go down?');
  });

  it('says so, and draws no model part, when no model ran in range, then all the data', () => {
    const script = event('s', 0, MIN, { who: 'script', kind: 'check' });
    const html = render(jobWith([script]), [script]);
    expect(html).toContain('No model runs in this range. Widen it in the time bar.');
    expect(html).not.toContain('aria-label="Time"');
    expect(html).toContain('All the data');
  });

  it('says how long a model was at work, and how long nothing ran, in the Time part', () => {
    const early = event('a', 0, 10 * MIN, { run: run('coder') });
    const late = event('b', 30 * MIN, 40 * MIN, { run: run('coder') });
    const html = render(jobWith([early, late]), [early, late]);
    expect(html).toContain('Of 40 min, agents worked 20 min and nothing was running for 20 min.');
  });

  it('shows the usual cost of the job in Is this normal? when a comparison is given', () => {
    const comparison: Comparison = {
      earlier: 3,
      rows: [{ name: 'Cost', now: '$4.00', usual: '$2.00', ratio: 2, word: 'more than usual' }],
    };
    const html = render(jobWith(events), events, comparison);
    expect(html).toContain('usual $2.00');
    expect(html).toContain('It cost more than usual.');
  });

  it('keeps an agent its colour when the range leaves out the others', () => {
    const coderRun = event('a', 0, 10 * MIN, { run: run('coder', { cost: 1 }) });
    const reviewRun = event('b', 10 * MIN, 20 * MIN, { run: run('reviewer', { cost: 0.1 }) });
    const all = render(jobWith([coderRun, reviewRun]), [coderRun, reviewRun]);
    const onlyCoder = render(jobWith([coderRun, reviewRun]), [coderRun]);
    const colour = (html: string) => html.match(/background:(var\(--[\w-]+\))"><\/i>coder/)?.[1];
    expect(colour(all)).toBeDefined();
    expect(colour(onlyCoder)).toBe(colour(all));
  });
});
