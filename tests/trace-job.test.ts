import { describe, expect, it } from 'vitest';
import { buildJob } from '../src/core/trace-job';
import type { TraceEventRow, TraceRunRow } from '../src/core/trace';
import type { Stage } from '../src/core/trace-stage';

const KEY = { source: 'squad', project: 'flow-tower', job: '525' };
const NODE_STAGES: Record<string, Stage> = { 'a.plan': 'plan', 'a.review': 'review' };
const stageOf = (tower: string | null, node: string | null) => (tower === 'T' && node ? NODE_STAGES[node] : undefined);
const PLAN = { tower: 'T', node: 'a.plan' };
const REVIEW = { tower: 'T', node: 'a.review' };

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

function row(id: string, kind: string, started: number, extra: Partial<TraceEventRow> = {}): TraceEventRow {
  return {
    id,
    source: 'squad',
    tower: null,
    runId: null,
    project: 'flow-tower',
    job: '525',
    phase: null,
    kind,
    name: null,
    started,
    ended: started,
    status: null,
    data: {},
    input: null,
    output: null,
    ...extra,
  };
}

describe('buildJob', () => {
  it('gives zero phases when there are no rows', () => {
    const job = buildJob(KEY, [], []);
    expect(job.phases).toEqual([]);
    expect(job.id).toBe('flow-tower #525');
  });

  it('falls back to the source for the id when project and job are unknown', () => {
    expect(buildJob({ source: 'squad', project: null, job: null }, [], []).id).toBe('squad');
  });

  it('names a build run, then review and fix phases in order', () => {
    const runs = [
      run('r1', 'developer', 1, 2),
      run('r2', 'reviewer', 3, 4, { outcome: 'finish', ...REVIEW }),
      run('r3', 'developer', 5, 6),
      run('r4', 'reviewer', 7, 8, REVIEW),
    ];
    const events = [
      row('e1', 'report', 4, { runId: 'r2', data: { verdict: 'changes' } }),
      row('e2', 'report', 8, { runId: 'r4', data: { verdict: 'approve' } }),
    ];
    const names = buildJob(KEY, runs, events, stageOf).phases.map((p) => p.name);
    expect(names).toEqual(['Build', 'Review 1', 'Fix 1', 'Review 2']);
  });

  it('puts two reviews in a row into one review phase', () => {
    const runs = [run('r1', 'reviewer', 1, 2, REVIEW), run('r2', 'security', 3, 4, REVIEW)];
    const job = buildJob(KEY, runs, [], stageOf);
    expect(job.phases).toHaveLength(1);
    expect(job.phases[0]).toMatchObject({ name: 'Review 1', kind: 'review' });
    expect(job.phases[0].events.map((e) => e.phase)).toEqual([0, 0]);
  });

  it('counts a run of a review-stage node as a review', () => {
    const runs = [run('r1', 'developer', 1, 2), run('r2', 'tester', 3, 4, REVIEW)];
    expect(buildJob(KEY, runs, [], stageOf).phases.map((p) => [p.name, p.kind])).toEqual([
      ['Build', 'work'],
      ['Review 1', 'review'],
    ]);
  });

  it('keeps a plan-stage run that runs after work in the work phase', () => {
    const runs = [run('r1', 'developer', 1, 2), run('r2', 'triage', 3, 4, PLAN)];
    expect(buildJob(KEY, runs, [], stageOf).phases.map((p) => [p.name, p.kind])).toEqual([['Build', 'work']]);
  });

  it('keeps a plan-stage run in Plan and makes later work a Build', () => {
    const runs = [run('r1', 'triage', 1, 2, PLAN), run('r2', 'developer', 3, 4)];
    const phases = buildJob(KEY, runs, [], stageOf).phases;
    expect(phases.map((p) => [p.name, p.kind])).toEqual([
      ['Plan', 'plan'],
      ['Build', 'work'],
    ]);
  });

  it('skips a row whose run is missing and keeps a row with no run', () => {
    const runs = [run('r1', 'developer', 1, 2)];
    const events = [row('e1', 'check', 3, { runId: 'gone', name: 'lint' }), row('e2', 'commit', 4, { name: 'feat: x' })];
    const titles = buildJob(KEY, runs, events).phases.flatMap((p) => p.events.map((e) => e.id));
    expect(titles).toEqual(['r1', 'e2']);
  });

  it('takes the latest decision for a finding', () => {
    const runs = [run('r1', 'reviewer', 1, 2, REVIEW)];
    const events = [
      row('f1', 'finding', 1, { runId: 'r1', name: 'a.ts', data: { what: 'bug' } }),
      row('d1', 'decision', 3, { name: 'f1', status: 'postponed', data: { reason: 'later' } }),
      row('d2', 'decision', 5, { name: 'f1', status: 'fixed', data: { reason: 'done', commit: 'abc' } }),
    ];
    const finding = buildJob(KEY, runs, events, stageOf).phases[0].events[0].run?.findings[0];
    expect(finding).toMatchObject({ outcome: 'fixed', reason: 'done', commit: 'abc' });
  });

  it('takes the title from the issue row when there is one', () => {
    const withIssue = buildJob(KEY, [], [row('i1', 'issue', 1, { data: { title: 'Trace view' } })]);
    expect(withIssue.title).toBe('Trace view');
  });

  it('takes the title from the first commit, with a step suffix cut off', () => {
    const steps = [
      row('c1', 'commit', 1, { name: 'feat: a, step 2 of 3 (#2)' }),
      row('c2', 'commit', 2, { name: 'feat: b' }),
    ];
    expect(buildJob(KEY, [], steps).title).toBe('feat: a');
    expect(buildJob(KEY, [], steps.slice(1)).title).toBe('feat: b');
  });

  it('takes the tower of its runs, else of its events, and gives none when no row has one', () => {
    const withRun = buildJob(KEY, [run('r1', 'developer', 1, 2, { tower: 'Sales' })], [row('e1', 'check', 3, { tower: 'Ops' })]);
    expect(withRun.tower).toBe('Sales');
    const eventsOnly = buildJob(KEY, [], [row('e1', 'check', 3, { tower: 'Ops' }), row('e2', 'check', 4, { tower: 'Sales' })]);
    expect(eventsOnly.tower).toBe('Sales');
    expect(buildJob(KEY, [run('r1', 'developer', 1, 2)], []).tower).toBeUndefined();
  });

  it('makes a run with no stage work when there is no stageOf, even if its agent is named reviewer', () => {
    const runs = [run('r1', 'reviewer', 1, 2)];
    expect(buildJob(KEY, runs, []).phases.map((p) => [p.name, p.kind])).toEqual([['Build', 'work']]);
  });

  it('titles a job made only of step commits', () => {
    const commits = [row('c1', 'commit', 1, { name: 'fix: c, step 02-b-route (#525)' })];
    expect(buildJob(KEY, [], commits).title).toBe('fix: c');
  });
});
