import { describe, expect, it } from 'vitest';
import { buildJob } from '../src/core/trace-job';
import type { TraceRunRow } from '../src/core/trace';
import type { AnalysisView } from '../src/core/analysis-query';
import { headerOf, viewOnPaper } from '../src/app/trace/print/printModel';
import { comparisonOf } from '../src/app/trace/normal';
import type { TraceJobSummary } from '../src/server/trace-db';

const KEY = { source: 'squad', project: 'flow-tower', job: '525' };
const WHOLE: AnalysisView = { source: 'squad', project: 'flow-tower', job: '525', range: [0, 1], hidden: [], query: '' };
const T0 = Date.UTC(2025, 2, 4, 9, 30);
const SEC = 1e3;

function run(id: string, agent: string, started: number, ended: number, extra: Partial<TraceRunRow> = {}): TraceRunRow {
  return {
    id,
    source: 'squad',
    tower: null,
    project: 'flow-tower',
    job: '525',
    phase: null,
    agent,
    model: null,
    node: null,
    commitSha: null,
    parentId: null,
    configHash: null,
    started,
    ended,
    outcome: 'finish',
    mode: null,
    cost: null,
    promptTokens: null,
    cachedTokens: null,
    outputTokens: null,
    ...extra,
  };
}

/** Four back-to-back runs of 100 s each: three developer runs, then one tester run. */
function fourRuns() {
  const runs = [
    run('r1', 'developer', T0, T0 + 100 * SEC),
    run('r2', 'developer', T0 + 100 * SEC, T0 + 200 * SEC),
    run('r3', 'developer', T0 + 200 * SEC, T0 + 300 * SEC),
    run('r4', 'tester', T0 + 300 * SEC, T0 + 400 * SEC),
  ];
  return buildJob(KEY, runs, []);
}

describe('viewOnPaper: what the printed Analysis shows for a view', () => {
  it('shows every event and no sentence for the whole job', () => {
    const job = fourRuns();
    const paper = viewOnPaper(job, [], WHOLE);
    expect(paper.focused).toHaveLength(4);
    expect(paper.scope).toBeUndefined();
  });

  it('names the range in the sentence, with the events it leaves', () => {
    const paper = viewOnPaper(fourRuns(), [], { ...WHOLE, range: [0, 0.5] });
    expect(paper.focused).toHaveLength(2);
    expect(paper.scope).toBe('This PDF covers part of the job: time 0%–50%. 2 of 4 events.');
  });

  it('names a hidden role in the sentence, with the events it leaves', () => {
    const paper = viewOnPaper(fourRuns(), [], { ...WHOLE, hidden: ['tester'] });
    expect(paper.focused).toHaveLength(3);
    expect(paper.scope).toBe('This PDF covers part of the job: hidden lanes: tester. 3 of 4 events.');
  });

  it('names the search in the sentence, with the events it keeps', () => {
    const paper = viewOnPaper(fourRuns(), [], { ...WHOLE, query: 'tester' });
    expect(paper.focused).toHaveLength(1);
    expect(paper.scope).toBe('This PDF covers part of the job: search "tester". 1 of 4 events.');
  });

  it('gives no sentence when a search keeps every event', () => {
    const paper = viewOnPaper(fourRuns(), [], { ...WHOLE, query: 'er' });
    expect(paper.focused).toHaveLength(4);
    expect(paper.scope).toBeUndefined();
  });

  it('gives the comparison that comparisonOf gives for the same job', () => {
    const job = fourRuns();
    const summary: TraceJobSummary = { source: 'squad', tower: null, project: 'flow-tower', job: '525', start: T0, end: T0 + 400 * SEC, runs: 4, cost: null, failed: 0 };
    const jobs = [summary];
    expect(viewOnPaper(job, jobs, WHOLE).comparison).toEqual(comparisonOf(job, jobs));
  });
});

describe('headerOf: the line under the title of the printed Analysis', () => {
  it('writes the day once when the job starts and ends on the same day', () => {
    const job = buildJob(KEY, [run('r1', 'developer', T0, T0 + 60 * SEC)], []);
    expect(headerOf(job)).toEqual(['4 March 2025, 09:30 to 09:31 UTC']);
  });

  it('writes both dates when the job runs past midnight UTC', () => {
    const job = buildJob(KEY, [run('r1', 'developer', T0, T0 + 25 * 3600 * SEC)], []);
    expect(headerOf(job)).toEqual(['4 March 2025, 09:30 to 5 March 2025, 10:30 UTC']);
  });

  it('finds the start and end of a job with 200,000 events', () => {
    const runs = Array.from({ length: 200_000 }, (_, i) => run(`r${i}`, 'developer', T0, T0 + 60 * SEC));
    expect(headerOf(buildJob(KEY, runs, []))).toEqual(['4 March 2025, 09:30 to 09:31 UTC']);
  });

  it('gives no line when the job has no events', () => {
    expect(headerOf(buildJob(KEY, [], []))).toEqual([]);
  });
});
