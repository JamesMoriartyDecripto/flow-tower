import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TraceEvent, TraceJob, TraceRun } from '../src/core/trace';
import { clipIds, clipSpans, useTrace } from '../src/app/trace/store';
import { axisOf, shownEvents } from '../src/app/trace/selectors';
import { runTraceAction } from '../src/app/trace/keys';

const MIN = 60e3;

function run(agent: string, overrides: Partial<TraceRun> = {}): TraceRun {
  return { agent, calls: 1, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...overrides };
}

function event(id: string, start: number, end: number, overrides: Partial<TraceEvent> = {}): TraceEvent {
  return { id, phase: 0, who: 'model', kind: 'run', title: id, start, end, failed: false, run: run('coder'), ...overrides };
}

// Two phases: a plan at 0..2 min and a review at 20..22 min, with 18 idle minutes between them.
const job: TraceJob = {
  id: 'job-1',
  source: 'squad',
  phases: [
    { name: 'Plan', kind: 'plan', events: [event('p1', 0, MIN, { who: 'person', run: undefined }), event('a1', MIN, 2 * MIN, { run: run('architect') })] },
    { name: 'Review', kind: 'review', events: [event('r1', 20 * MIN, 21 * MIN, { phase: 1, run: run('reviewer', { verdict: 'changes' }) }), event('r2', 21 * MIN, 22 * MIN, { phase: 1, failed: true })] },
  ],
};

const jobJson = (j: TraceJob) => ({ ok: true, json: async () => j });
const listJson = (jobs: unknown[]) => ({ ok: true, json: async () => ({ jobs }) });
const summary = (job: string) => ({ source: 'squad', project: 'flow-tower', tower: 'Flow Tower', job, start: 0, end: 1, runs: 1, cost: null, failed: 0 });

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

beforeEach(() => {
  useTrace.setState(useTrace.getInitialState(), true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function fileOf(tower: string | undefined, id = 'file-1') {
  return { job: { ...job, id, tower }, from: 'me', made: 0, texts: {} };
}

describe('trace store: files that wait for their tower', () => {
  it('opens a pending file once the scope of its tower arrives', () => {
    useTrace.getState().hold(fileOf('Flow Tower'));
    useTrace.getState().setScope({ names: ['Flow Tower'] });
    expect(useTrace.getState().opened.map((o) => o.job.id)).toEqual(['file-1']);
    expect(useTrace.getState().space).toBe('trace');
    expect(useTrace.getState().pending).toBeUndefined();
  });

  it('drops a pending file when another scope arrives', () => {
    useTrace.getState().hold(fileOf('Flow Tower'));
    useTrace.getState().setScope({ names: ['Other'] });
    expect(useTrace.getState().opened).toEqual([]);
    expect(useTrace.getState().space).toBe('tower');
    expect(useTrace.getState().pending).toBeUndefined();
  });

  it('marks a file opened over its own tower as not alone', () => {
    useTrace.getState().setScope({ names: ['Flow Tower'] });
    useTrace.getState().openFile(fileOf('Flow Tower'));
    expect(useTrace.getState().alone).toBe(false);
  });

  it('marks a file opened with alone as alone', () => {
    useTrace.getState().openFile(fileOf(undefined), true);
    expect(useTrace.getState().alone).toBe(true);
  });

  it('marks a shown file whose tower is not in the scope as alone', () => {
    useTrace.getState().setScope({ names: ['Other'] });
    useTrace.getState().showOpened(fileOf('Flow Tower'));
    expect(useTrace.getState().alone).toBe(true);
  });

  it('marks a shown file whose tower is in the scope as not alone', () => {
    useTrace.getState().setScope({ names: ['Flow Tower'] });
    useTrace.getState().showOpened(fileOf('Flow Tower'));
    expect(useTrace.getState().alone).toBe(false);
  });

  it('clears alone when a job from the list opens', async () => {
    useTrace.getState().openFile(fileOf(undefined), true);
    vi.stubGlobal('fetch', vi.fn(async () => jobJson(job)));
    await useTrace.getState().open({ source: 'squad', project: 'flow-tower', job: 'a' });
    expect(useTrace.getState().alone).toBe(false);
  });
});

describe('trace store: the list and opening a job', () => {
  it('lists the jobs the route answers, and an empty list when the route refuses', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => listJson([summary('a')])));
    await useTrace.getState().refresh();
    expect(useTrace.getState().jobs).toEqual([summary('a')]);

    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    await useTrace.getState().refresh();
    expect(useTrace.getState().jobs).toEqual([]);
  });

  it('leaves the list empty when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    await useTrace.getState().refresh();
    expect(useTrace.getState().jobs).toEqual([]);
  });

  it('keeps the project folders of the last answer when a later request fails', async () => {
    const repos = { 'tower-1': 'flow-tower' };
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ jobs: [summary('a')], repos }) })));
    await useTrace.getState().refresh();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    await useTrace.getState().refresh();
    expect(useTrace.getState().repos).toEqual(repos);
  });

  it('opens a job by its key and resets the view to the whole job', async () => {
    const fetchMock = vi.fn(async (_url: string) => jobJson(job));
    vi.stubGlobal('fetch', fetchMock);
    useTrace.setState({ range: [0.5, 0.6], phase: 1, event: 'r1', hidden: new Set(['coder']), picked: new Set(['a1']), query: 'x', head: 0.3 });

    await useTrace.getState().open({ source: 'squad', project: 'flow-tower', job: '#525' });

    expect(fetchMock.mock.calls[0][0]).toBe('/api/traces/job?source=squad&project=flow-tower&job=%23525');
    const s = useTrace.getState();
    expect(s.job).toEqual(job);
    expect(s.status).toBe('idle');
    expect(s).toMatchObject({ range: [0, 1], phase: undefined, event: undefined, query: '', head: undefined });
    expect(s.hidden.size).toBe(0);
    expect(s.picked.size).toBe(0);
  });

  it('leaves the project and job out of the request when the run has none', async () => {
    const fetchMock = vi.fn(async (_url: string) => jobJson(job));
    vi.stubGlobal('fetch', fetchMock);
    await useTrace.getState().open({ source: 'squad', project: null, job: null });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/traces/job?source=squad');
  });

  it('reports an error and keeps no job when the job does not exist', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    await useTrace.getState().open({ source: 'squad', project: null, job: 'gone' });
    expect(useTrace.getState()).toMatchObject({ job: undefined, status: 'error' });
  });

  it('stops playing when a job is opened', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jobJson(job)));
    useTrace.setState({ playing: true });
    await useTrace.getState().open({ source: 'squad', project: null, job: 'a' });
    expect(useTrace.getState().playing).toBe(false);
  });

  it('stops playing when a file is opened', () => {
    useTrace.setState({ playing: true });
    useTrace.getState().openFile({ job, from: '', made: 0, texts: {} });
    expect(useTrace.getState().playing).toBe(false);
  });

  it('stops playing when an opened job is shown', () => {
    useTrace.setState({ playing: true });
    useTrace.getState().showOpened({ job, from: '', made: 0, texts: {} });
    expect(useTrace.getState().playing).toBe(false);
  });

  it('lets a slow open that is answered after showOpened change nothing', async () => {
    const slow = deferred<unknown>();
    vi.stubGlobal('fetch', vi.fn().mockReturnValueOnce(slow.promise));
    const opening = useTrace.getState().open({ source: 'squad', project: null, job: 'late' });
    useTrace.getState().showOpened({ job: { ...job, id: 'shown' }, from: '', made: 0, texts: {} });
    slow.resolve({ ok: true, json: async () => ({ ...job, id: 'late' }) });
    await opening;
    expect(useTrace.getState().job?.id).toBe('shown');
  });

  it('never lets a slower older answer replace a newer job', async () => {
    const older = deferred<unknown>();
    const newer = deferred<unknown>();
    const older2 = { ...job, id: 'older' };
    const newer2 = { ...job, id: 'newer' };
    vi.stubGlobal('fetch', vi.fn()
      .mockReturnValueOnce(older.promise)
      .mockReturnValueOnce(newer.promise));

    const first = useTrace.getState().open({ source: 'squad', project: null, job: 'a' });
    const second = useTrace.getState().open({ source: 'squad', project: null, job: 'b' });
    newer.resolve({ ok: true, json: async () => newer2 });
    await second;
    older.resolve({ ok: true, json: async () => older2 });
    await first;

    expect(useTrace.getState().job?.id).toBe('newer');
  });
});

describe('trace store: spaces', () => {
  it('starts on the tower space with no job', () => {
    expect(useTrace.getState()).toMatchObject({ space: 'tower', status: 'idle' });
    expect(useTrace.getState().job).toBeUndefined();
  });

  it('switching to the tower space loads nothing', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await useTrace.getState().goTo('tower');
    expect(useTrace.getState().space).toBe('tower');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('opens the newest job of the open tower when trace is entered with none open', async () => {
    const fetchMock = vi.fn(async (url: string) => (url === '/api/traces' ? listJson([summary('newest'), summary('older')]) : jobJson(job)));
    vi.stubGlobal('fetch', fetchMock);
    useTrace.setState({ scope: { names: ['Flow Tower'], repo: 'flow-tower' } });
    await useTrace.getState().goTo('trace');
    expect(useTrace.getState().space).toBe('trace');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/traces/job?source=squad&project=flow-tower&job=newest');
    expect(useTrace.getState().job).toEqual(job);
  });

  it('opens nothing when the only jobs belong to another project', async () => {
    const other = { ...summary('elsewhere'), project: 'other-repo' };
    const fetchMock = vi.fn(async (url: string) => (url === '/api/traces' ? listJson([other]) : jobJson(job)));
    vi.stubGlobal('fetch', fetchMock);
    useTrace.setState({ scope: { names: ['Flow Tower'], repo: 'flow-tower' } });
    await useTrace.getState().goTo('trace');
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(['/api/traces']);
    expect(useTrace.getState().job).toBeUndefined();
  });

  it('closes the open job and drops a slow answer when the scope changes', async () => {
    const slow = deferred<unknown>();
    vi.stubGlobal('fetch', vi.fn().mockReturnValueOnce(slow.promise));
    useTrace.setState({ job, scope: { names: ['Shop'] }, range: [0.2, 0.3], hidden: new Set(['coder']) });
    const opening = useTrace.getState().open({ source: 'squad', project: null, job: 'late' });
    useTrace.getState().setScope({ names: ['Billing'] });
    slow.resolve({ ok: true, json: async () => ({ ...job, id: 'late' }) });
    await opening;
    expect(useTrace.getState()).toMatchObject({ job: undefined, range: [0, 1], scope: { names: ['Billing'] } });
    expect(useTrace.getState().hidden.size).toBe(0);
  });

  it('keeps the open job when the scope is set again to the same tower and project', () => {
    useTrace.setState({ job, scope: { names: ['Shop'], repo: 'shop-repo' }, range: [0.2, 0.3] });
    useTrace.getState().setScope({ names: ['Shop'], repo: 'shop-repo' });
    expect(useTrace.getState()).toMatchObject({ job, range: [0.2, 0.3] });
  });

  it('keeps the open job when the folder name arrives for the same tower', () => {
    useTrace.setState({ job, scope: { names: ['Shop'] }, range: [0.2, 0.3] });
    useTrace.getState().setScope({ names: ['Shop'], repo: 'shop-repo' });
    expect(useTrace.getState()).toMatchObject({ job, range: [0.2, 0.3], scope: { names: ['Shop'], repo: 'shop-repo' } });
  });

  it('still opens a job being loaded when the folder name arrives for the same tower', async () => {
    const slow = deferred<unknown>();
    vi.stubGlobal('fetch', vi.fn().mockReturnValueOnce(slow.promise));
    useTrace.setState({ scope: { names: ['Shop'] } });
    const opening = useTrace.getState().open({ source: 'squad', project: null, job: 'late' });
    useTrace.getState().setScope({ names: ['Shop'], repo: 'shop-repo' });
    slow.resolve({ ok: true, json: async () => ({ ...job, id: 'late' }) });
    await opening;
    expect(useTrace.getState().job?.id).toBe('late');
  });

  it('closes the open job when the folder changes to another one', () => {
    useTrace.setState({ job, scope: { names: ['Shop'], repo: 'shop-repo' } });
    useTrace.getState().setScope({ names: ['Shop'], repo: 'other-repo' });
    expect(useTrace.getState().job).toBeUndefined();
  });

  it('does not replace a file opened while the job list loads', async () => {
    const list = deferred<unknown>();
    const fetchMock = vi.fn((url: string) => (url === '/api/traces' ? list.promise : Promise.resolve(jobJson(job))));
    vi.stubGlobal('fetch', fetchMock);
    const entering = useTrace.getState().goTo('trace');
    useTrace.getState().openFile({ job: { ...job, id: 'picked' }, from: '', made: 0, texts: {} });
    list.resolve(listJson([summary('newest')]));
    await entering;
    expect(useTrace.getState().job?.id).toBe('picked');
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(['/api/traces']);
  });

  it('goes to the tower space when the shown job is removed and nothing else is open', () => {
    useTrace.setState({ space: 'trace', job, opened: [{ job, from: '', made: 0, texts: {} }] });
    useTrace.getState().removeOpened(job);
    expect(useTrace.getState()).toMatchObject({ job: undefined, space: 'tower' });
  });

  it('closes an alone job when the tower is entered and keeps its file opened', async () => {
    useTrace.getState().openFile(fileOf(undefined), true);
    await useTrace.getState().goTo('tower');
    expect(useTrace.getState()).toMatchObject({ job: undefined, alone: false, space: 'tower' });
    expect(useTrace.getState().opened.map((o) => o.job.id)).toEqual(['file-1']);
  });

  it('keeps a job of the tower open when the tower is entered', async () => {
    useTrace.getState().setScope({ names: ['Flow Tower'] });
    useTrace.getState().openFile(fileOf('Flow Tower'));
    await useTrace.getState().goTo('tower');
    expect(useTrace.getState()).toMatchObject({ space: 'tower', alone: false });
    expect(useTrace.getState().job?.id).toBe('file-1');
  });

  it('keeps the open job when analysis is entered', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    useTrace.setState({ job });
    await useTrace.getState().goTo('analysis');
    expect(useTrace.getState().space).toBe('analysis');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('trace store: range', () => {
  it('keeps a range inside the axis', () => {
    useTrace.getState().setRange([-0.5, 2]);
    expect(useTrace.getState().range).toEqual([0, 1]);
  });

  it('turns a reversed range the right way round', () => {
    useTrace.getState().setRange([0.7, 0.2]);
    expect(useTrace.getState().range).toEqual([0.2, 0.7]);
  });

  it('never makes a range narrower than 0.004 of the axis', () => {
    useTrace.getState().setRange([0.5, 0.5]);
    const [a, b] = useTrace.getState().range;
    expect(b - a).toBeCloseTo(0.004);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(b).toBeLessThanOrEqual(1);
  });

  it('keeps the minimum width at the right edge too', () => {
    useTrace.getState().setRange([1, 1]);
    expect(useTrace.getState().range).toEqual([0.996, 1]);
  });

  it('accepts a range that is wide enough', () => {
    useTrace.getState().setRange([0.1, 0.4]);
    expect(useTrace.getState().range).toEqual([0.1, 0.4]);
  });
});

describe('trace store: phases', () => {
  beforeEach(() => {
    useTrace.setState({ job });
  });

  it('shows a phase from its first event to the next phase', () => {
    useTrace.getState().showPhase(0, false);
    const { range, phase } = useTrace.getState();
    expect(phase).toBe(0);
    expect(range[0]).toBe(0);
    // Plan spans 0..2 min of work, then 18 idle minutes compressed to a gap: Review starts well past the middle.
    expect(range[1]).toBeGreaterThan(0.1);
    expect(range[1]).toBeLessThan(0.9);
  });

  it('closes the open event when a phase is chosen', () => {
    useTrace.setState({ event: 'a1' });
    useTrace.getState().showPhase(1, false);
    expect(useTrace.getState()).toMatchObject({ phase: 1, event: undefined });
  });

  it('extends the range over a phase instead of replacing it', () => {
    useTrace.setState({ range: [0.5, 0.6] });
    useTrace.getState().showPhase(0, true);
    expect(useTrace.getState().range[0]).toBe(0);
  });

  it('shows only the events of the phase when its range ends where the next phase starts', () => {
    const flow: TraceJob = {
      id: 'flow',
      source: 'squad',
      phases: [
        { name: 'Build', kind: 'work', events: [event('b1', 0, MIN, { phase: 0 })] },
        { name: 'Review 1', kind: 'review', events: [event('r1', MIN, 2 * MIN, { phase: 1 })] },
        { name: 'Fix 1', kind: 'work', events: [event('f1', 2 * MIN, 3 * MIN, { phase: 2 })] },
      ],
    };
    useTrace.setState({ job: flow });
    useTrace.getState().showPhase(1, false);
    const s = useTrace.getState();
    expect(shownEvents(flow, s.range, s.hidden).map((e) => e.id)).toEqual(['r1']);
  });

  it('ignores a phase that does not exist', () => {
    useTrace.getState().showPhase(9, false);
    expect(useTrace.getState()).toMatchObject({ phase: undefined, range: [0, 1] });
  });
});

describe('trace store: events', () => {
  beforeEach(() => {
    useTrace.setState({ job });
  });

  it('shows the track of an event again and widens the range to contain it', () => {
    useTrace.setState({ hidden: new Set(['reviewer', 'coder']), range: [0, 0.1] });
    useTrace.getState().openEvent('r1');
    const s = useTrace.getState();
    expect(s.event).toBe('r1');
    expect(s.hidden.has('reviewer')).toBe(false);
    expect(s.hidden.has('coder')).toBe(true);
    // r1 runs at 20 min, after the compressed gap: the range must reach past the Review phase's start.
    expect(s.range[0]).toBe(0);
    expect(s.range[1]).toBeGreaterThan(0.75);
  });

  it('closes the open phase when the event belongs to another one', () => {
    useTrace.setState({ phase: 0 });
    useTrace.getState().openEvent('r1');
    expect(useTrace.getState()).toMatchObject({ event: 'r1', phase: undefined });
  });

  it('keeps the open phase when the event belongs to it', () => {
    useTrace.setState({ phase: 0 });
    useTrace.getState().openEvent('a1');
    expect(useTrace.getState().phase).toBe(0);
  });

  it('keeps the range when the event is already inside it', () => {
    useTrace.setState({ range: [0, 1] });
    useTrace.getState().openEvent('a1');
    expect(useTrace.getState().range).toEqual([0, 1]);
  });

  it('moves the playhead to the start of the event when one is on', () => {
    useTrace.setState({ head: 0.05 });
    useTrace.getState().openEvent('a1');
    expect(useTrace.getState().head).toBeCloseTo(axisOf(job).x(MIN));
  });

  it('keeps the playhead unset when there is none', () => {
    useTrace.getState().openEvent('a1');
    expect(useTrace.getState().head).toBeUndefined();
  });

  it('keeps the playhead where it is when asked to keep the clip', () => {
    useTrace.setState({ head: 0.05, event: 'p1' });
    useTrace.getState().openEvent('a1', true);
    expect(useTrace.getState().head).toBe(0.05);
  });

  it('pins the clip it had when asked to keep it, and drops the pin otherwise', () => {
    useTrace.setState({ event: 'p1', from: 0.02 });
    useTrace.getState().openEvent('a1', true);
    expect(useTrace.getState()).toMatchObject({ event: 'a1', pinned: ['p1'], from: 0.02 });
    useTrace.getState().openEvent('r1');
    expect(useTrace.getState()).toMatchObject({ event: 'r1', pinned: undefined, from: undefined });
  });

  it('does nothing for an event that is not in the job', () => {
    useTrace.getState().openEvent('nope');
    expect(useTrace.getState().event).toBeUndefined();
  });
});

describe('trace store: calls in a feed line', () => {
  beforeEach(() => {
    useTrace.setState({ job });
  });

  it('stops the replay, moves the playhead to the line and keeps the clip', () => {
    const share = axisOf(job).x(30e3);
    useTrace.setState({ event: 'p1', playing: true });
    useTrace.getState().openCall('a1', 2, share);
    expect(useTrace.getState()).toMatchObject({ playing: false, event: 'a1', call: 2, head: share, from: share, pinned: ['p1'] });
  });

  it('clears the call when another event is opened', () => {
    useTrace.setState({ event: 'a1', call: 2 });
    useTrace.getState().openEvent('r1');
    expect(useTrace.getState()).toMatchObject({ event: 'r1', call: undefined });
  });

  it('clears the call when a line without a step is opened', () => {
    useTrace.getState().openCall('a1', undefined, axisOf(job).x(MIN));
    expect(useTrace.getState()).toMatchObject({ event: 'a1', call: undefined });
  });
});

describe('trace store: Esc steps back through a call, an event, a replay', () => {
  beforeEach(() => {
    useTrace.setState({ job });
  });

  it('clears the call first, then the event, and leaves the event to the next Esc', () => {
    useTrace.getState().openCall('a1', 0, axisOf(job).x(30e3));

    runTraceAction('back');
    expect(useTrace.getState()).toMatchObject({ event: 'a1', call: undefined });

    runTraceAction('back');
    expect(useTrace.getState()).toMatchObject({ event: undefined, playing: false, head: undefined, from: undefined });
  });

  it('ends a replay of the whole range, and puts a dragged start back, when nothing else is open', () => {
    const share = axisOf(job).x(30e3);
    useTrace.setState({ playing: true, head: share, from: share });

    runTraceAction('back');
    expect(useTrace.getState()).toMatchObject({ playing: false, head: undefined, from: undefined });
  });
});

describe('trace store: the replay clip and the playhead', () => {
  beforeEach(() => {
    useTrace.setState({ job });
  });

  it('plays the open event, then the picked events when none is open', () => {
    useTrace.setState({ picked: new Set(['r1', 'r2']), event: 'a1' });
    expect(clipIds(useTrace.getState())).toEqual(['a1']);
    useTrace.setState({ event: undefined });
    expect(clipIds(useTrace.getState())).toEqual(['r1', 'r2']);
  });

  it('plays the whole range when nothing is picked or open', () => {
    expect(clipSpans(useTrace.getState())).toEqual([[0, 1]]);
  });

  it('plays the spans of the open event, not the whole range', () => {
    useTrace.getState().openEvent('a1');
    expect(clipSpans(useTrace.getState())).toEqual([[axisOf(job).x(MIN), axisOf(job).x(2 * MIN)]]);
  });

  it('sets the playhead and its start to the share, kept inside the range', () => {
    useTrace.setState({ range: [0.2, 0.5] });
    useTrace.getState().setHead(0.9);
    expect(useTrace.getState()).toMatchObject({ head: 0.499, from: 0.499 });
    useTrace.getState().setHead(0.1);
    expect(useTrace.getState()).toMatchObject({ head: 0.2, from: 0.2 });
  });

  it('keeps the playhead MIN_SPAN inside the end of the range', () => {
    useTrace.setState({ range: [0.2, 0.5] });
    useTrace.getState().setHead(0.5);
    expect(useTrace.getState().head).toBeCloseTo(0.499);
    expect(useTrace.getState().head).toBeLessThan(0.5);
  });

  it('leaves the clip alone when the playhead is on it', () => {
    useTrace.getState().openEvent('a1');
    const at = axisOf(job).x(MIN) + 0.01;
    useTrace.getState().setHead(at);
    expect(useTrace.getState().pinned).toBeUndefined();
  });

  it('replays to the end of the range when the playhead is off the clip', () => {
    useTrace.getState().openEvent('a1');
    useTrace.getState().setHead(axisOf(job).x(20 * MIN));
    expect(useTrace.getState().pinned).toEqual([]);
    expect(clipSpans(useTrace.getState())).toEqual([[0, 1]]);
  });

  it('clears the playhead and its start', () => {
    useTrace.getState().setHead(0.3);
    useTrace.getState().clearHead();
    expect(useTrace.getState()).toMatchObject({ head: undefined, from: undefined });
  });

  it('plays nothing from a picked event that is out of the range', () => {
    useTrace.setState({ range: [0, 0.1], settled: [0, 0.1], picked: new Set(['r1']) });
    expect(clipIds(useTrace.getState())).toEqual([]);
    expect(clipSpans(useTrace.getState())).toEqual([[0, 0.1]]);
  });

  it('gives up the open event as the clip when the playhead is set on its end', () => {
    useTrace.getState().openEvent('a1');
    useTrace.getState().setHead(axisOf(job).x(2 * MIN));
    expect(useTrace.getState().pinned).toEqual([]);
  });

  it('keeps the start of the playhead when the range changes around it', () => {
    useTrace.setState({ from: 0.3, head: 0.3 });
    useTrace.getState().setRange([0.2, 0.5]);
    expect(useTrace.getState().from).toBe(0.3);
    useTrace.getState().setRange([0.4, 0.6]);
    expect(useTrace.getState().from).toBeUndefined();
  });

  it('drops the pinned clip and the start when a pick is made', () => {
    useTrace.setState({ pinned: ['a1'], from: 0.1 });
    useTrace.getState().pick(['r1'], false);
    expect(useTrace.getState()).toMatchObject({ pinned: undefined, from: undefined });
  });
});

describe('trace store: stepping through events', () => {
  beforeEach(() => {
    useTrace.setState({ job });
  });

  it('opens the first event going forward and the last going back when none is open', () => {
    useTrace.getState().step(1);
    expect(useTrace.getState().event).toBe('p1');
    useTrace.setState({ event: undefined });
    useTrace.getState().step(-1);
    expect(useTrace.getState().event).toBe('r2');
  });

  it('opens the next and the previous event in time order', () => {
    useTrace.setState({ event: 'a1' });
    useTrace.getState().step(1);
    expect(useTrace.getState().event).toBe('r1');
    useTrace.getState().step(-1);
    expect(useTrace.getState().event).toBe('a1');
  });

  it('stays on the first and the last event at either end', () => {
    useTrace.setState({ event: 'r2' });
    useTrace.getState().step(1);
    expect(useTrace.getState().event).toBe('r2');
    useTrace.setState({ event: 'p1' });
    useTrace.getState().step(-1);
    expect(useTrace.getState().event).toBe('p1');
  });

  it('skips events on a hidden track', () => {
    useTrace.setState({ event: 'a1', hidden: new Set(['reviewer']) });
    useTrace.getState().step(1);
    expect(useTrace.getState().event).toBe('r2');
  });

  it('steps only through picked events when any are picked', () => {
    useTrace.setState({ event: 'p1', picked: new Set(['p1', 'r2']) });
    useTrace.getState().step(1);
    expect(useTrace.getState().event).toBe('r2');
  });
});

describe('trace store: problems, tracks, picks, search', () => {
  beforeEach(() => {
    useTrace.setState({ job });
  });

  it('moves to the next problem after the current event', () => {
    useTrace.getState().nextProblem();
    expect(useTrace.getState().event).toBe('r1');
    useTrace.getState().nextProblem();
    expect(useTrace.getState().event).toBe('r2');
  });

  it('goes back to the first problem after the last one', () => {
    useTrace.setState({ event: 'r2' });
    useTrace.getState().nextProblem();
    expect(useTrace.getState().event).toBe('r1');
  });

  it('hides one track and shows it again on a second toggle', () => {
    useTrace.getState().toggleTrack('coder', false);
    expect(useTrace.getState().hidden).toEqual(new Set(['coder']));
    useTrace.getState().toggleTrack('coder', false);
    expect(useTrace.getState().hidden.size).toBe(0);
  });

  it('shows only one track when asked to, hiding the rest', () => {
    useTrace.getState().toggleTrack('reviewer', true);
    expect([...useTrace.getState().hidden].sort()).toEqual(['architect', 'coder', 'person']);
  });

  it('replaces the picked events, or adds to them', () => {
    useTrace.getState().pick(['a1'], false);
    useTrace.getState().pick(['r1'], true);
    expect([...useTrace.getState().picked]).toEqual(['a1', 'r1']);
    useTrace.getState().pick(['r2'], false);
    expect([...useTrace.getState().picked]).toEqual(['r2']);
  });

  it('closes the open event when a pick is made', () => {
    useTrace.setState({ event: 'a1' });
    useTrace.getState().pick(['r1'], false);
    expect(useTrace.getState().event).toBeUndefined();
  });

  it('keeps the open event when the pick is empty', () => {
    useTrace.setState({ event: 'a1' });
    useTrace.getState().pick([], false);
    expect(useTrace.getState().event).toBe('a1');
  });

  it('keeps the search text', () => {
    useTrace.getState().search('lint');
    expect(useTrace.getState().query).toBe('lint');
  });
});

describe('trace store: whole job', () => {
  it('clears the filters, the phase, the event and the playhead, and stops the replay', () => {
    useTrace.setState({
      job,
      range: [0.2, 0.3],
      phase: 1,
      event: 'r1',
      hidden: new Set(['coder']),
      picked: new Set(['a1']),
      query: 'lint',
      head: 0.4,
      playing: true,
    });
    useTrace.getState().showWhole();
    const s = useTrace.getState();
    expect(s).toMatchObject({ range: [0, 1], phase: undefined, event: undefined, query: '', head: undefined, playing: false });
    expect(s.hidden.size).toBe(0);
    expect(s.picked.size).toBe(0);
    expect(s.job).toEqual(job);
  });
});
