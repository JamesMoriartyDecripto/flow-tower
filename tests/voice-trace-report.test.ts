import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceJob, TraceRun } from '../src/core/trace';
import { figures, findEvents, overview, phaseReport, promptOf, type JobView } from '../src/app/voice/trace-report';
import { eventReport } from '../src/app/voice/trace-event-report';
import { clock, duration } from '../src/app/trace/time';

const MIN = 60_000;

function run(extra: Partial<TraceRun> = {}): TraceRun {
  return { agent: 'coder', model: 'model-a', calls: 0, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...extra };
}

function event(id: string, startMin: number, endMin: number, extra: Partial<TraceEvent> = {}): TraceEvent {
  return {
    id,
    phase: 0,
    who: 'model',
    kind: 'run',
    title: `title ${id}`,
    start: startMin * MIN,
    end: endMin * MIN,
    failed: false,
    ...extra,
  };
}

function job(): TraceJob {
  return {
    id: 'j1',
    source: 'squad',
    project: 'demo',
    job: '7',
    phases: [
      {
        name: 'Build',
        kind: 'work',
        events: [
          event('a', 0, 10, { run: run({ cost: 0.5, files: ['src/cart.ts'], findings: [] }) }),
          event('b', 10, 20, { run: run({ cost: undefined, files: [] }) }),
        ],
      },
      {
        name: 'Review',
        kind: 'review',
        events: [
          event('c', 30, 40, {
            run: run({
              agent: 'reviewer',
              cost: 0.25,
              verdict: 'changes',
              files: [],
              findings: [{ id: 'f1', severity: 'high', file: 'src/tax.ts', what: 'Tax is wrong.' }],
            }),
          }),
        ],
      },
    ],
  };
}

function view(extra: Partial<JobView> = {}): JobView {
  return { job: job(), range: [0, 1], hidden: new Set(), picked: new Set(), query: '', ...extra };
}

describe('trace report counts', () => {
  it('reports the number of phases and events of the job', () => {
    const report = overview(view());
    expect(report.phases.map((p) => p.number)).toEqual([1, 2]);
    expect(report.runs).toBe(3);
    expect(report.in_view).toBe('the whole job');
  });

  it('gives the number of an event counted over the whole job', () => {
    expect(eventReport(view(), 3).title).toBe('title c');
    expect(eventReport(view(), 3).phase).toBe('Review');
  });
});

describe('trace report costs', () => {
  it('says at least when some run has no recorded cost', () => {
    expect(overview(view()).cost).toBe('at least $0.750');
  });

  it('says no outcome is recorded for an objection without one', () => {
    expect(eventReport(view(), 3).objections.items).toEqual([
      { severity: 'high', file: 'src/tax.ts', what: 'Tax is wrong.', outcome: 'No recorded outcome' },
    ]);
  });
});

describe('trace report overview times', () => {
  it('counts the working time of the runs only, and the time from start to end of the job', () => {
    const mixed: JobView = view({
      job: { id: 'j5', source: 'squad', phases: [{ name: 'Work', kind: 'work', events: [event('w', 0, 10, { run: run() }), event('s', 10, 30, { who: 'script' })] }] } as unknown as TraceJob,
    });
    expect(overview(mixed).a_model_working).toBe(duration(10 * MIN));
    expect(overview(mixed).start_to_end).toBe(duration(30 * MIN));
  });
});

describe('trace report problems', () => {
  const failing: JobView = view({
    job: {
      id: 'j6',
      source: 'squad',
      phases: [{
        name: 'Work',
        kind: 'work',
        events: [
          event('e1', 0, 1, { run: run({ agent: 'coder' }) }),
          event('e2', 1, 2, { failed: true, title: 'security one', run: run({ agent: 'security', outcome: 'truncated-answer' }) }),
          event('e3', 2, 3, { failed: true, title: 'security two', run: run({ agent: 'security' }) }),
          event('e4', 3, 4, { failed: true, run: run({ agent: 'coder' }) }),
          event('e5', 4, 5, { run: run({ agent: 'coder' }) }),
        ],
      }],
    } as unknown as TraceJob,
  });

  it('counts the runs that did not finish per role, the most first', () => {
    const groups = figures(failing, 'problems').groups;
    expect(groups[0].of).toBe('did_not_finish');
    expect(groups[0].rows).toEqual([
      { label: 'security', value: '2 of 2' },
      { label: 'coder', value: '1 of 3' },
    ]);
  });

  it('labels each problem with its role and its outcome', () => {
    const rows = figures(failing, 'problems').groups.find((g) => g.of === 'events')?.rows;
    expect(rows).toContainEqual({ label: 'security: security one', value: 'event 2, truncated-answer' });
    expect(rows).toContainEqual({ label: 'security: security two', value: 'event 3' });
  });
});

describe('trace report answers', () => {
  it('says whether the job worked, from the same rules as the page', () => {
    expect(overview(view()).did_it_work).toEqual({ answer: 'not yet', line: 'reviewer still asked for changes at the end.' });
  });

  it('lists the objections still open, and the points that went well and wrong', () => {
    const report = overview(view());
    expect(report.still_open.items).toEqual(['What became of the 1 objection was not recorded.']);
    expect(report.went_well.items).toEqual(['3 runs finished.']);
    expect(report.went_wrong.items).toEqual(['1 serious objection was right or is still open.']);
  });

  it('says what to improve, with the wait the job spent doing nothing', () => {
    expect(overview(view()).to_improve).toEqual({
      items: [{ text: 'Start the next step sooner.', why: 'Nothing was running for 10 min of 40 min, 10 min of them at once.' }],
      more: 0,
    });
  });

  it('compares with earlier jobs only when the job has a listed summary', () => {
    expect(overview(view()).compared_with_earlier_jobs).toBeNull();
    const tower = (job: string, start: number) => ({ source: 'squad', tower: 'Flow Tower', project: 'demo', job, start, end: start + 1, runs: 2, cost: 1, failed: 0 });
    const listed = [tower('1', 1), tower('2', 2), tower('3', 3), tower('7', 10)];
    expect(overview(view({ listed })).compared_with_earlier_jobs).toMatchObject({ earlier: 3 });
  });

  it('gives each node its runs, finished runs, cost, lost cost, objections raised and right', () => {
    expect(figures(view(), 'nodes').groups[0].rows).toEqual([
      { label: 'agent coder', value: '2 runs, 2 finished, cost at least $0.500, lost $0.000, 0 objections raised, 0 right' },
      { label: 'agent reviewer', value: '1 run, 1 finished, cost $0.250, lost $0.000, 1 objection raised, 0 right' },
    ]);
  });

  it('gives the problems the same went-wrong points as the overview', () => {
    const rows = figures(view(), 'problems').groups.find((g) => g.of === 'went_wrong')?.rows;
    expect(rows).toEqual([{ label: 'point', value: '1 serious objection was right or is still open.' }]);
  });
});

describe('trace report prompt', () => {
  it('takes the text of the input named task over the role and skills beside it', () => {
    const taskRun = run({
      inputs: [
        { name: 'role', text: { hash: 'h-role' } },
        { name: 'skills', text: { hash: 'h-skills' } },
        { name: 'task', text: { hash: 'h-task' } },
      ],
    });
    expect(promptOf(taskRun)).toEqual({ hash: 'h-task' });
  });

  it('takes the input named prompt when no input is named task', () => {
    const promptRun = run({ inputs: [{ name: 'other', text: { hash: 'h-other' } }, { name: 'prompt', text: { hash: 'h-prompt' } }] });
    expect(promptOf(promptRun)).toEqual({ hash: 'h-prompt' });
  });
});

describe('trace report range', () => {
  it('narrows the figures to the range but not the list of phases', () => {
    const narrow = view({ range: [0, 0.3] });
    expect(overview(narrow).phases).toHaveLength(2);
    expect(overview(narrow).in_view).toBe('a part');
    const rows = figures(narrow, 'cost').groups[0].rows;
    expect(rows.find((r) => r.label === 'Build')?.value).toBe('at least $0.500');
    expect(rows.find((r) => r.label === 'Review')).toBeUndefined();
  });
});

describe('trace report figures', () => {
  it('gives each figures group its own list, named by its kind', () => {
    const groups = figures(view(), 'cost').groups;
    expect(groups.map((g) => g.of)).toEqual(['phases', 'roles', 'models']);
  });

  it('keeps every role and model of a 25-phase job, the most costly first', () => {
    const phases = Array.from({ length: 25 }, (_, i) => ({
      name: `Phase ${i + 1}`,
      kind: 'work',
      events: [event(`p${i}`, i, i + 1, { run: run({ agent: i % 2 ? 'coder' : 'tester', model: i % 3 ? 'model-a' : 'model-b', cost: (i + 1) / 100 }) })],
    }));
    const big = view({ job: { id: 'j4', source: 'squad', phases } as unknown as TraceJob });
    const groups = figures(big, 'cost').groups;
    const phaseGroup = groups.find((g) => g.of === 'phases');
    expect(phaseGroup).toMatchObject({ rows: expect.any(Array), more: 5 });
    expect(phaseGroup?.rows).toHaveLength(20);
    expect(groups.find((g) => g.of === 'roles')?.rows.map((r) => r.label)).toEqual(['tester', 'coder']);
    expect(groups.find((g) => g.of === 'models')?.rows.map((r) => r.label)).toEqual(['model-a', 'model-b']);
  });
});

describe('trace report search', () => {
  it('finds an event by a file named only in an objection', () => {
    const found = findEvents(view(), ['tax.ts']);
    expect(found.count).toBe(1);
    expect(found.events[0]).toMatchObject({ number: 3, phase: 2, title: 'title c' });
  });
});

describe('trace report limits', () => {
  it('says how many more when a list is longer than its limit', () => {
    const many = Array.from({ length: 14 }, (_, i) => event(`e${i}`, i, i + 1));
    const big: JobView = view({ job: { id: 'j2', source: 'squad', phases: [{ name: 'Big', kind: 'work', events: many }] } });
    const report = phaseReport(big, 1);
    expect(report.events.items).toHaveLength(14);
    expect(report.events.more).toBe(0);
    const tools = Array.from({ length: 14 }, (_, i) => ({ kind: 'tool' as const, name: `t${i}`, failed: false, start: 0, end: 1, tone: 'read' as const, cut: false }));
    const withTools = view({ job: { id: 'j3', source: 'squad', phases: [{ name: 'Tools', kind: 'work', events: [event('x', 0, 1, { run: run({ steps: tools }) })] }] } });
    const detail = eventReport(withTools, 1);
    expect(detail.tools.items).toHaveLength(14);
    expect(detail.tools.more).toBe(0);
  });

  it('lists at most 40 tool calls, then says how many more, but always lists a failed one', () => {
    const steps = Array.from({ length: 45 }, (_, i) => ({ kind: 'tool' as const, name: `t${i}`, failed: i === 44, start: 0, end: 1, tone: 'read' as const, cut: false }));
    const big: JobView = view({ job: { id: 'j7', source: 'squad', phases: [{ name: 'Tools', kind: 'work', events: [event('x', 0, 1, { run: run({ steps }) })] }] } });
    const detail = eventReport(big, 1);
    expect(detail.tools.items).toHaveLength(41);
    expect(detail.tools.items[40]).toMatchObject({ number: 45, name: 't44', failed: true });
    expect(detail.tools.more).toBe(4);
  });
});

describe('trace report event detail', () => {
  const detailed: JobView = view({
    job: {
      id: 'j8',
      source: 'squad',
      phases: [{
        name: 'Work',
        kind: 'work',
        events: [event('d', 0, 2, {
          title: 'T'.repeat(700),
          step: 'build',
          commit: 'abc123',
          url: 'https://example.test/run',
          run: run({
            inputTokens: 1200,
            cachedTokens: 400,
            outputTokens: 90,
            calls: 3,
            rebuilt: true,
            steps: [
              { kind: 'call', name: 'model', failed: false, start: 0, end: 1, tone: 'read', cut: false },
              { kind: 'tool', name: 'read', target: 'a.ts', failed: false, start: 1000, end: 2000, tone: 'read', cut: false, input: { hash: 'h-in' } },
            ],
            findings: [{ id: 'f2', severity: 'low', what: 'Naming.', why: 'Unclear.', fix: 'Rename.', outcome: 'fixed', reason: 'Done.', commit: 'def456' }],
          }),
        })],
      }],
    } as unknown as TraceJob,
  });

  it('gives the clock times, the step, commit, url, tokens and model calls of the event', () => {
    const detail = eventReport(detailed, 1);
    expect(detail).toMatchObject({
      started: clock(0),
      ended: clock(2 * MIN, 0),
      step: 'build',
      commit: 'abc123',
      url: 'https://example.test/run',
      tokens: { in: 1200, cached: 400, out: 90 },
      model_calls: 3,
      rebuilt: 'the times of its single calls are not recorded',
    });
  });

  it('gives the why, fix, reason and commit of an objection, and cuts a text at 600 characters', () => {
    const detail = eventReport(detailed, 1);
    expect(detail.title).toHaveLength(600);
    expect(detail.objections.items[0]).toMatchObject({ why: 'Unclear.', fix: 'Rename.', reason: 'Done.', commit: 'def456' });
  });

  it('leaves out a field with no value instead of inventing it', () => {
    const detail = eventReport(view(), 1);
    expect(detail).not.toHaveProperty('step');
    expect(detail).not.toHaveProperty('commit');
    expect(detail).not.toHaveProperty('rebuilt');
    expect(detail).not.toHaveProperty('open_call');
    expect(detail.tokens).not.toHaveProperty('in');
  });

  it('gives each tool call its number and whether its request and answer can be read, but no times when the run is rebuilt', () => {
    const detail = eventReport(detailed, 1);
    expect(detail.tools.items).toEqual([
      { number: 1, name: 'read', target: 'a.ts', failed: false, request: true, answer: false },
    ]);
  });

  it('gives each tool call of a run that was not rebuilt its clock time and how long it took', () => {
    const live: JobView = view({
      job: {
        id: 'j9',
        source: 'squad',
        phases: [{ name: 'Tools', kind: 'work', events: [event('x', 0, 2, { run: run({ steps: [{ kind: 'tool', name: 'read', failed: false, start: 1000, end: 61000, tone: 'read', cut: false }] }) })] }],
      } as unknown as TraceJob,
    });
    const detail = eventReport(live, 1);
    expect(detail.tools.items[0]).toMatchObject({ at: clock(1000, 0), took: duration(60_000) });
  });

  it('names the open call when it is a tool call of the open event', () => {
    const detail = eventReport({ ...detailed, event: 'd', call: 1 }, 1);
    expect(detail.open_call).toMatchObject({ call: 1, name: 'read', target: 'a.ts' });
  });

  it('names the open call as a model call when it is not a tool call', () => {
    const detail = eventReport({ ...detailed, event: 'd', call: 0 }, 1);
    expect(detail.open_call).toMatchObject({ call: 'model call', name: 'model' });
  });
});
