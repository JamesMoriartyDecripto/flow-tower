import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TraceEvent, TraceJob, TracePhase, TraceRun } from '../src/core/trace';
import type { TraceJobSummary } from '../src/server/trace-db';
import { Head } from '../src/app/trace/board/Head';
import { Tiles } from '../src/app/trace/board/Tiles';
import { tiles, type Tile } from '../src/app/trace/board/tileModel';
import { trend } from '../src/app/trace/trend';
import { compare } from '../src/app/trace/normal';

const noop = () => undefined;

function run(over: Partial<TraceRun> = {}): TraceRun {
  return { agent: 'coder', calls: 1, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...over };
}

function event(over: Partial<TraceEvent>): TraceEvent {
  return { id: 'e', phase: 0, who: 'model', kind: 'run', title: 'run', start: 0, end: 60e3, failed: false, ...over };
}

function summary(over: Partial<TraceJobSummary>): TraceJobSummary {
  return { source: 'flow', tower: 'Billing', project: 'shop', job: '1', start: 0, end: 60e3, runs: 2, cost: 1, failed: 0, ...over };
}

function tile(list: Tile[], name: string): Tile {
  const found = list.find((t) => t.name === name);
  if (!found) throw new Error(`no tile ${name}`);
  return found;
}

describe('trace board top: the tiles of a job', () => {
  it('shows the cost with its usual value and a down tone when it was less than usual', () => {
    const now = summary({ job: 'now', start: 10e6, cost: 0.2 });
    const earlier = [1, 2, 3].map((n) => summary({ job: `j${n}`, start: n * 1e6, cost: 1 }));
    const jobs = [...earlier, now];
    const list = tiles([event({ run: run({ cost: 0.2 }) })], trend(now, jobs), compare(now, jobs));
    const cost = tile(list, 'Cost');
    expect(cost.value).toBe('$0.20');
    expect(cost.line).toBe('usual $1.00');
    expect(cost.tone).toBe('good');
    expect(cost.direction).toBe('down');
  });

  it('shows no usual line and no bars without earlier jobs', () => {
    const job = summary({ job: 'only', start: 1e6, cost: 0.5 });
    const list = tiles([event({ run: run({ cost: 0.5 }) })], trend(job, [job]), compare(job, [job]));
    const cost = tile(list, 'Cost');
    expect(cost.line).toBe('');
    expect(cost.bars).toBeUndefined();
    expect(cost.usual).toBeUndefined();
  });

  it('marks finished runs bad when they are 5 points under the usual', () => {
    const now = summary({ job: 'now', start: 10e6, runs: 10, failed: 3 });
    const earlier = [1, 2, 3].map((n) => summary({ job: `j${n}`, start: n * 1e6, runs: 10, failed: 0 }));
    const jobs = [...earlier, now];
    const events = [event({ run: run(), failed: true }), ...Array.from({ length: 9 }, () => event({ run: run() }))];
    const finished = tile(tiles(events, trend(now, jobs), compare(now, jobs)), 'Runs that finished');
    expect(finished.value).toBe('90%');
    expect(finished.tone).toBe('bad');
  });

  it('shows no cut-answers tile when no limit is recorded', () => {
    const list = tiles([event({ run: run() })], undefined, undefined);
    expect(list.map((t) => t.name)).not.toContain('Spent on answers cut short');
  });

  it('shows the cut share with its loss when a limit is recorded', () => {
    const cut = event({ run: run({ steps: [{ kind: 'call', limited: true, cost: 1 } as never], cost: 1 }), failed: true });
    const plain = event({ run: run({ steps: [{ kind: 'call', limited: false, cost: 1 } as never], cost: 1 }) });
    const list = tiles([cut, plain], undefined, undefined);
    const spent = tile(list, 'Spent on answers cut short');
    expect(spent.line).toBe('1 cut, 1 run lost for good');
    expect(spent.share).toBe(0.5);
  });

  it('shows no objections tile without findings', () => {
    const list = tiles([event({ run: run() })], undefined, undefined);
    expect(list.map((t) => t.name)).not.toContain('Objections fixed');
  });

  it('says both of a severity when two fixed objections share it', () => {
    const finding = { id: 'a', severity: 'low' as const, what: 'x', outcome: 'fixed' as const };
    const list = tiles([event({ run: run({ findings: [finding, { ...finding, id: 'b' }, { ...finding, id: 'c', outcome: 'dropped' }] }) })], undefined, undefined);
    const fixed = tile(list, 'Objections fixed');
    expect(fixed.value).toBe('2 of 3');
    expect(fixed.line).toBe('both of low severity');
  });

  it('names the most serious fixed severity when they differ', () => {
    const list = tiles(
      [event({ run: run({ findings: [{ id: 'a', severity: 'medium', what: 'x', outcome: 'fixed' }, { id: 'b', severity: 'low', what: 'y', outcome: 'fixed' }] }) })],
      undefined,
      undefined,
    );
    expect(tile(list, 'Objections fixed').line).toBe('the most serious was medium');
  });
});

function job(phases: TracePhase[], over: Partial<TraceJob> = {}): TraceJob {
  return { id: 'j', source: 'flow', tower: 'Billing', project: 'shop', job: '533', title: 'Ship it', phases, ...over };
}

function head(over: Partial<Parameters<typeof Head>[0]>) {
  const phases: TracePhase[] = over.phases ?? [{ name: 'build', kind: 'work', events: [] }];
  return renderToStaticMarkup(
    createElement(Head, {
      job: job(phases),
      phases,
      partial: false,
      comparison: undefined,
      onPick: noop,
      onNode: noop,
      tower: undefined,
      ...over,
    }),
  );
}

describe('trace board top: the drawing of a tile with a usual of 0', () => {
  function drawing(cost: number) {
    const now = summary({ job: 'now', start: 10e6, cost });
    const earlier = [1, 2, 3].map((n) => summary({ job: `j${n}`, start: n * 1e6, cost: 0 }));
    const jobs = [...earlier, now];
    const list = tiles([event({ run: run({ cost }) })], trend(now, jobs), compare(now, jobs));
    return renderToStaticMarkup(createElement(Tiles, { tiles: [tile(list, 'Cost')], onJob: noop }));
  }

  it('draws no NaN and no bar when every job cost 0', () => {
    const html = drawing(0);
    expect(html).not.toContain('NaN');
    expect(html).not.toContain('<rect');
  });

  it('draws the job that cost something at full height when the usual is 0', () => {
    const html = drawing(0.5);
    expect(html).not.toContain('NaN');
    expect(html).toMatch(/<rect[^>]*height="46"/);
  });
});

describe('trace board top: the drawing of a tile with a usual above 0', () => {
  it('fills the height with a cut bar and scales the others by the cut line, not by the cut bar', () => {
    const now = summary({ job: 'now', start: 10e6, cost: 50 });
    const earlier = [1, 2, 3, 4].map((n) => summary({ job: `j${n}`, start: n * 1e6, cost: 1 }));
    const jobs = [...earlier, now];
    const list = tiles([event({ run: run({ cost: 50 }) })], trend(now, jobs), compare(now, jobs));
    const html = renderToStaticMarkup(createElement(Tiles, { tiles: [tile(list, 'Cost')], onJob: noop }));
    const heights = [...html.matchAll(/<rect[^>]*height="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(heights).toHaveLength(5);
    expect(heights[4]).toBeCloseTo(46);
    expect(heights[0]).toBeCloseTo(46 / 2.6);
    expect(heights[1]).toBeCloseTo(46 / 2.6);
    expect(heights[2]).toBeCloseTo(46 / 2.6);
    expect(heights[3]).toBeCloseTo(46 / 2.6);
  });
});

describe('trace board top: the head', () => {
  it('says nothing needs a change when there is no improvement', () => {
    expect(head({})).toContain('Nothing here needs a change, by these rules.');
  });

  it('marks the range in view as only a part of the job when partial', () => {
    expect(head({ partial: true })).toContain('This speaks of the whole job, not only the range in view.');
    expect(head({ partial: false })).not.toContain('This speaks of the whole job');
  });

  it('shows the job number and the title', () => {
    const html = head({});
    expect(html).toContain('#533');
    expect(html).toContain('Ship it');
  });
});
