import { describe, expect, it } from 'vitest';
import type { TraceJobSummary } from '../src/server/trace-db';
import { trend, type Trend } from '../src/app/trace/trend';

function summary(over: Partial<TraceJobSummary>): TraceJobSummary {
  return { source: 'flow', tower: 'Billing', project: 'shop', job: '1', start: 0, end: 60e3, runs: 2, cost: 1, failed: 0, ...over };
}

function at(n: number, over: Partial<TraceJobSummary> = {}): TraceJobSummary {
  return summary({ job: `j${n}`, start: n * 1e6, end: n * 1e6 + 60e3, ...over });
}

function costOf(rows: Trend[] | undefined): Trend | undefined {
  return rows?.find((r) => r.name === 'Cost');
}

describe('trace trend: how the last jobs of a tower move', () => {
  it('shows no trend with only 3 jobs', () => {
    expect(trend(at(3), [at(1), at(2), at(3)])).toBeUndefined();
  });

  it('shows the cost of each of 4 jobs, this one included', () => {
    const now = at(4, { cost: 4 });
    const result = costOf(trend(now, [at(1, { cost: 1 }), at(2, { cost: 2 }), at(3, { cost: 3 }), now]));
    expect(result?.jobs).toBe(4);
    expect(result?.points.map((p) => [p.job.job, p.value])).toEqual([
      ['j1', 1],
      ['j2', 2],
      ['j3', 3],
      ['j4', 4],
    ]);
    expect(result?.text(4)).toBe('$4.000');
  });

  it('keeps the last 20 jobs in order of start', () => {
    const jobs = Array.from({ length: 25 }, (_, i) => at(i + 1, { cost: i + 1 }));
    const result = costOf(trend(jobs[24], jobs));
    expect(result?.jobs).toBe(20);
    expect(result?.points).toHaveLength(20);
    expect(result?.points[0]?.job.job).toBe('j6');
    expect(result?.points[19]?.job.job).toBe('j25');
  });

  it('keeps this job even when it is older than the last 20', () => {
    const jobs = Array.from({ length: 25 }, (_, i) => at(i + 1, { cost: i + 1 }));
    const result = costOf(trend(jobs[0], jobs));
    expect(result?.jobs).toBe(20);
    expect(result?.points.map((p) => p.job.job)).toContain('j1');
    expect(result?.points).toHaveLength(20);
  });

  it('leaves a job with no known cost out of the cost trend but counts it', () => {
    const now = at(5, { cost: 5 });
    const jobs = [at(1, { cost: 1 }), at(2, { cost: null }), at(3, { cost: 3 }), at(4, { cost: 4 }), now];
    const result = costOf(trend(now, jobs));
    expect(result?.jobs).toBe(5);
    expect(result?.points.map((p) => p.job.job)).toEqual(['j1', 'j3', 'j4', 'j5']);
  });

  it('leaves out a job of another tower', () => {
    const now = at(4, { cost: 4 });
    const other = at(5, { tower: 'Shop', cost: 100 });
    const result = costOf(trend(now, [at(1), at(2), at(3), now, other]));
    expect(result?.jobs).toBe(4);
    expect(result?.points.map((p) => p.job.job)).not.toContain('j5');
  });
});
