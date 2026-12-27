import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceRun, TraceStep } from '../src/core/trace';
import { dataRows, filterRows, sortRows, toCsv } from '../src/app/trace/dataRows';

function step(over: Partial<TraceStep> = {}): TraceStep {
  return { kind: 'call', name: 'read', failed: false, start: 0, end: 2000, tone: 'read', cut: false, ...over };
}

function event(over: Partial<TraceEvent> = {}, run?: Partial<TraceRun>): TraceEvent {
  const base: TraceEvent = { id: 'e', phase: 1, who: 'model', kind: 'run', title: 'Review', start: 0, end: 1000, failed: false };
  if (!run) return { ...base, ...over };
  const full: TraceRun = { agent: 'reviewer', calls: 1, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...run };
  return { ...base, run: full, ...over };
}

describe('dataRows', () => {
  it('has one row per event at the events level, with the duration and the cost text', () => {
    const rows = dataRows([event({}, { model: 'gpt', cost: 0.5 }), event({ id: 'p', kind: 'note', title: 'Said' })], 'events');
    expect(rows).toHaveLength(2);
    expect(rows[0].cells.duration.text).toBe('1.0 s');
    expect(rows[0].cells.cost.text).toBe('$0.500');
    expect(rows[0].cells.model.text).toBe('gpt');
    expect(rows[1].cells.cost.text).toBe('');
  });

  it('has one row per call and tool of the runs at the steps level, and none for an event without a run', () => {
    const run = event({ title: 'Review' }, { model: 'gpt', steps: [step({ cost: 0.2, inputTokens: 10, outputTokens: 3 }), step({ kind: 'tool', name: 'grep', target: 'a.ts', failed: true, end: 500, cut: true })] });
    const rows = dataRows([run, event({ id: 'n', kind: 'note' })], 'steps');
    expect(rows).toHaveLength(2);
    expect(rows[0].cells.name.text).toBe('read');
    expect(rows[0].cells.duration.text).toBe('2.0 s');
    expect(rows[0].cells.cost.text).toBe('$0.200');
    expect(rows[0].cells.inputTokens.text).toBe('10');
    expect(rows[0].cells.result.text).toBe('ok');
    expect(rows[1].cells.target.text).toBe('a.ts');
    expect(rows[1].cells.duration.text).toBe('0.5 s');
    expect(rows[1].cells.result.text).toBe('failed');
  });
});

describe('sortRows', () => {
  const rows = dataRows(
    [event({ id: 'a' }, { cost: 0.5 }), event({ id: 'b' }), event({ id: 'c' }, { cost: 0.1 })],
    'events',
  );

  it('sorts up with the unknown values last', () => {
    expect(sortRows(rows, 'cost', false).map((r) => r.event.id)).toEqual(['c', 'a', 'b']);
  });

  it('sorts down with the unknown values still last', () => {
    expect(sortRows(rows, 'cost', true).map((r) => r.event.id)).toEqual(['a', 'c', 'b']);
  });
});

describe('filterRows', () => {
  const rows = dataRows(
    [event({ id: 'a', title: 'Review of login' }, { model: 'gpt', outcome: 'failed' }), event({ id: 'b', title: 'Review of billing' }, { model: 'gpt' })],
    'events',
  );

  it('keeps the rows where every word appears in some column, ignoring case', () => {
    expect(filterRows(rows, ['REVIEW', 'login']).map((r) => r.event.id)).toEqual(['a']);
    expect(filterRows(rows, ['review']).map((r) => r.event.id)).toEqual(['a', 'b']);
  });
});

describe('toCsv', () => {
  it('quotes a cell with a quote, a comma and a new line, doubling the quote', () => {
    const rows = dataRows([event({ title: 'Say "hi", then\nbye' })], 'events');
    expect(toCsv(rows)).toContain('"Say ""hi"", then\nbye"');
  });

  it('puts a quote in front of a cell that could run as a formula', () => {
    const rows = dataRows([event({ title: '=1+1' })], 'events');
    expect(toCsv(rows)).toContain(",'=1+1,");
  });

  it('leaves a negative number as it is', () => {
    const rows = dataRows([event({}, { inputTokens: -5 })], 'events');
    const csv = toCsv(rows);
    expect(csv).toContain(',-5,');
    expect(csv).not.toContain("'-5");
  });
});
