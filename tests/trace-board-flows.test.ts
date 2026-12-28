import { describe, expect, it } from 'vitest';
import type { TraceEvent, TracePhase } from '../src/core/trace';
import { moneyItems } from '../src/app/trace/board/MoneyFlow';
import { reviewItems } from '../src/app/trace/board/ReviewFlow';

function run(agent: string, cost: number | undefined, extra: Partial<TraceEvent> = {}, findings: object[] = []): TraceEvent {
  return { run: { agent, cost, findings }, ...extra } as unknown as TraceEvent;
}

const hues = new Map([
  ['coder', 'orange'],
  ['judge', 'cyan'],
]);

describe('moneyItems', () => {
  const build = run('coder', 2);
  const failed = run('coder', 1, { failed: true } as Partial<TraceEvent>);
  const judge = run('judge', 3);
  const phases: TracePhase[] = [
    { name: 'build', events: [build, failed] },
    { name: 'review', events: [judge] },
  ] as TracePhase[];

  it('gives one item per agent, phase and end, with the cost, the colour and the runs', () => {
    const items = moneyItems(phases, hues);
    const finished = items.find((it) => it.path.join('/') === 'coder/build/Finished')!;
    expect(finished.value).toBe(2);
    expect(finished.color).toBe('orange');
    expect(finished.strong).toBe(false);
    expect(finished.sources).toEqual([build]);
    expect(items.find((it) => it.path.join('/') === 'judge/review/Finished')!.value).toBe(3);
  });

  it('makes the failed run strong and ends it in Did not finish', () => {
    const item = moneyItems(phases, hues).find((it) => it.path.join('/') === 'coder/build/Did not finish')!;
    expect(item.value).toBe(1);
    expect(item.strong).toBe(true);
    expect(item.sources).toEqual([failed]);
  });

  it('sums to the known cost of the runs', () => {
    const total = moneyItems(phases, hues).reduce((sum, it) => sum + it.value, 0);
    expect(total).toBe(6);
  });

  it('drops the phase stage when there is one phase', () => {
    const items = moneyItems([{ name: 'build', events: [build, failed] }] as TracePhase[], hues);
    expect(items.map((it) => it.path)).toEqual([
      ['coder', 'Finished'],
      ['coder', 'Did not finish'],
    ]);
  });

  it('folds seven agents into five names and the rest into other agents', () => {
    const many = Array.from({ length: 7 }, (_, i) => run(`agent${i}`, i + 1));
    const items = moneyItems([{ name: 'build', events: many }] as TracePhase[], new Map());
    const names = new Set(items.map((it) => it.path[0]));
    expect(names.size).toBe(5);
    expect(names).toContain('other agents');
  });

  it('leaves out a run with an unknown cost and a run that costs nothing', () => {
    const items = moneyItems([{ name: 'build', events: [run('coder', undefined), run('judge', 0)] }] as TracePhase[], hues);
    expect(items).toEqual([]);
  });

  it('gives no item when every run costs nothing', () => {
    const items = moneyItems([{ name: 'build', events: [run('coder', 0), run('judge', 0)] }] as TracePhase[], hues);
    expect(items).toEqual([]);
  });
});

describe('reviewItems', () => {
  const fixed = { severity: 'high', outcome: 'fixed' };
  const dropped = { severity: 'low', outcome: 'dropped' };
  const first = run('coder', 1, {}, [fixed, dropped]);
  const second = run('judge', 1, {}, [{ severity: 'high', outcome: 'fixed' }]);

  it('gives one item per agent, severity and outcome, counting the findings and their runs', () => {
    const items = reviewItems([first, second], hues);
    const highFixed = items.find((it) => it.path.join('/') === 'coder/high/Fixed')!;
    expect(highFixed.value).toBe(1);
    expect(highFixed.color).toBe('orange');
    expect(highFixed.strong).toBe(true);
    expect(highFixed.sources).toEqual([first]);
    expect(items.find((it) => it.path.join('/') === 'coder/low/Dropped')!.strong).toBe(false);
  });

  it('names a finding with no outcome Not recorded', () => {
    const item = reviewItems([run('coder', 1, {}, [{ severity: 'medium' }])], hues)[0];
    expect(item.path).toEqual(['coder', 'medium', 'Not recorded']);
  });

  it('gives no item when there is no finding', () => {
    expect(reviewItems([run('coder', 1)], hues)).toEqual([]);
  });
});
