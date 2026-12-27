import { describe, expect, it } from 'vitest';
import type { TraceJobSummary } from '../src/server/trace-db';
import { compare, comparisonOf, summaryOf, type UsualRow } from '../src/app/trace/normal';

function summary(over: Partial<TraceJobSummary>): TraceJobSummary {
  return { source: 'flow', tower: 'Billing', project: 'shop', job: '1', start: 0, end: 60e3, runs: 2, cost: 1, failed: 0, ...over };
}

function now(cost: number | null): TraceJobSummary {
  return summary({ job: '9', start: 1e9, end: 1e9 + 60e3, cost });
}

function earlier(n: number, cost: number | null): TraceJobSummary {
  return summary({ job: `e${n}`, start: n * 1e6, end: n * 1e6 + 60e3, cost });
}

function costRow(rows: UsualRow[]): UsualRow | undefined {
  return rows.find((r) => r.name === 'Cost');
}

describe('trace normal: how a job compares with its tower', () => {
  it('shows no figure with only 2 earlier jobs', () => {
    expect(compare(now(4), [earlier(1, 1), earlier(2, 2)])).toEqual({ earlier: 2, rows: [] });
  });

  it('takes the median of 3 earlier jobs when it is odd', () => {
    const result = compare(now(4), [earlier(1, 1), earlier(2, 2), earlier(3, 6)]);
    expect(result.earlier).toBe(3);
    expect(costRow(result.rows)).toEqual({ name: 'Cost', now: '$4.000', usual: '$2.000', ratio: 2, word: 'more than usual' });
  });

  it('takes the middle pair average of 4 earlier jobs when the median is even', () => {
    const result = compare(now(2.5), [earlier(1, 1), earlier(2, 2), earlier(3, 3), earlier(4, 10)]);
    expect(costRow(result.rows)).toEqual({ name: 'Cost', now: '$2.500', usual: '$2.500', ratio: 1, word: 'as usual' });
  });

  it('marks a cost under 0.67 of the usual as less than usual', () => {
    const result = compare(now(1), [earlier(1, 1), earlier(2, 2), earlier(3, 6)]);
    expect(costRow(result.rows)?.word).toBe('less than usual');
  });

  it('leaves out a job that started after this one', () => {
    const later = summary({ job: 'late', start: 2e9, end: 2e9 + 6e4, cost: 100 });
    const result = compare(now(4), [earlier(1, 1), earlier(2, 2), earlier(3, 6), later]);
    expect(result.earlier).toBe(3);
    expect(costRow(result.rows)?.usual).toBe('$2.000');
  });

  it('leaves out a job of another tower', () => {
    const other = summary({ job: 'other', tower: 'Shop', start: 3e6, end: 3e6 + 6e4, cost: 100 });
    const result = compare(now(4), [earlier(1, 1), earlier(2, 2), earlier(3, 6), other]);
    expect(result.earlier).toBe(3);
    expect(costRow(result.rows)?.usual).toBe('$2.000');
  });

  it('counts the earlier jobs with an unknown cost but takes the usual from the known ones', () => {
    const result = compare(now(4), [earlier(1, 1), earlier(2, 2), earlier(3, null), earlier(4, 6)]);
    expect(result.earlier).toBe(4);
    expect(costRow(result.rows)?.usual).toBe('$2.000');
  });

  it('shows no cost row when this job has no known cost', () => {
    const result = compare(now(null), [earlier(1, 1), earlier(2, 2), earlier(3, 6)]);
    expect(costRow(result.rows)).toBeUndefined();
  });

  it('has no ratio and reads more than usual when the usual cost is 0', () => {
    const result = compare(now(0.5), [earlier(1, 0), earlier(2, 0), earlier(3, 0)]);
    expect(costRow(result.rows)).toEqual({ name: 'Cost', now: '$0.500', usual: '$0.000', ratio: undefined, word: 'more than usual' });
  });

  it('reads as usual when the cost and the usual cost are both 0', () => {
    const result = compare(now(0), [earlier(1, 0), earlier(2, 0), earlier(3, 0)]);
    expect(costRow(result.rows)?.word).toBe('as usual');
  });
});

describe('trace normal: which listed job is this job', () => {
  it('finds the listed summary with the same source, project and job', () => {
    const jobs = [earlier(1, 1), earlier(2, 2)];
    expect(summaryOf({ source: 'flow', project: 'shop', job: 'e2' }, jobs)).toBe(jobs[1]);
  });

  it('finds no summary for a file, which is not listed as a job', () => {
    const jobs = [earlier(1, 1)];
    expect(summaryOf({ source: 'flow', project: null, job: null }, jobs)).toBeUndefined();
  });

  it('compares a listed job with its tower', () => {
    const jobs = [earlier(1, 1), earlier(2, 2), earlier(3, 6), now(4)];
    const result = comparisonOf({ source: 'flow', project: 'shop', job: '9' }, jobs);
    expect(result?.earlier).toBe(3);
    expect(costRow(result?.rows ?? [])).toEqual({ name: 'Cost', now: '$4.000', usual: '$2.000', ratio: 2, word: 'more than usual' });
  });

  it('has no comparison for a file, which is not listed as a job', () => {
    const jobs = [earlier(1, 1), earlier(2, 2), earlier(3, 6)];
    expect(comparisonOf({ source: 'flow', project: null, job: null }, jobs)).toBeUndefined();
  });
});
