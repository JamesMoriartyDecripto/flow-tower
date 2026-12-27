import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TraceJob } from '../src/core/trace';

vi.stubGlobal('location', { search: '' }); // the store reads URL parameters at import
vi.stubGlobal('window', new EventTarget());
const { runTraceTool } = await import('../src/app/voice/trace-tools');
const { runToolAsync } = await import('../src/app/voice/tools');
const { useTrace } = await import('../src/app/trace/store');

const scope = { names: ['Flow Tower'], repo: 'flow-tower' };
const summary = (job: string, tower: string | null, project: string) => ({ source: 'local', tower, project, job, start: 1, end: 2, runs: 1, cost: 0, failed: 0 });

const event = (id: string, title: string, start: number, failed = false) => ({
  id,
  title,
  who: 'coder',
  kind: 'step',
  start,
  end: start + 1000,
  failed,
});

const job = {
  id: 'job-1',
  title: 'Flow Tower #529',
  phases: [
    { name: 'Build', kind: 'work', events: [event('e1', 'Write tools', 0), event('e2', 'Write tests', 2000)] },
    { name: 'Review', kind: 'review', events: [event('e3', 'Check the tools', 4000, true)] },
  ],
} as unknown as TraceJob;

const parse = (text: string) => JSON.parse(text) as Record<string, unknown>;

beforeEach(() => {
  useTrace.setState({ job, jobs: [], opened: [], scope, phase: undefined, event: undefined, range: [0, 1], hidden: new Set(), playing: false });
});

afterEach(() => {
  vi.unstubAllGlobals();
  useTrace.setState({ job: undefined, jobs: [], opened: [], scope: undefined, phase: undefined, event: undefined });
});

describe('Trace voice tools', () => {
  it('moves the Trace store to a phase named by the user', async () => {
    const reply = parse(await runTraceTool('trace_phase', { phase: 'review' }));
    expect(reply.number).toBe(2);
    expect(useTrace.getState().phase).toBe(1);
  });

  it('reports the open event when no number is given', async () => {
    await runTraceTool('trace_event', { event: 3 });
    const reply = parse(await runTraceTool('trace_event', {}));
    expect(reply.number).toBe(3);
    expect(reply.title).toBe('Check the tools');
  });

  it('keeps the open call when trace_event names the event already open', async () => {
    useTrace.setState({ event: 'e1', call: 0 });
    await runTraceTool('trace_event', { event: 1 });
    expect(useTrace.getState().event).toBe('e1');
    expect(useTrace.getState().call).toBe(0);
  });

  it('reads the input of the open tool call when no tool is given', async () => {
    const callJob = {
      id: 'job-6',
      title: 'Flow Tower #529',
      phases: [{
        name: 'Build',
        kind: 'work',
        events: [{
          ...event('c6', 'Write tools', 0),
          run: {
            agent: 'coder',
            inputs: [],
            steps: [
              { kind: 'call', name: 'model', failed: false, start: 0, end: 1, tone: 'read', cut: false },
              { kind: 'tool', name: 'read', failed: false, start: 1, end: 2, tone: 'read', cut: false, input: { hash: 'h-in' } },
            ],
            files: [],
            findings: [],
          },
        }],
      }],
    } as unknown as TraceJob;
    const entry = { job: callJob, from: 'a file', made: 0, texts: { 'h-in': 'the call input' } };
    useTrace.setState({ job: callJob, opened: [entry], event: 'c6', call: 1 });
    const reply = parse(await runTraceTool('trace_text', { which: 'tool_input' }));
    expect(reply).toEqual({ event: 1, which: 'tool_input', text: 'the call input', truncated: false });
  });

  it('reads the open tool call when the event is named by its number', async () => {
    const callJob = {
      id: 'job-7',
      title: 'Flow Tower #529',
      phases: [{
        name: 'Build',
        kind: 'work',
        events: [{
          ...event('c7', 'Write tools', 0),
          run: {
            agent: 'coder',
            inputs: [],
            steps: [
              { kind: 'call', name: 'model', failed: false, start: 0, end: 1, tone: 'read', cut: false },
              { kind: 'tool', name: 'read', failed: false, start: 1, end: 2, tone: 'read', cut: false, input: { hash: 'h-named' } },
            ],
            files: [],
            findings: [],
          },
        }],
      }],
    } as unknown as TraceJob;
    const entry = { job: callJob, from: 'a file', made: 0, texts: { 'h-named': 'the named input' } };
    useTrace.setState({ job: callJob, opened: [entry], event: 'c7', call: 1 });
    const reply = parse(await runTraceTool('trace_text', { event: 1, which: 'tool_input' }));
    expect(reply).toEqual({ event: 1, which: 'tool_input', text: 'the named input', truncated: false });
  });

  it('answers every figures topic for the open job', async () => {
    for (const topic of ['time', 'cost', 'reviews', 'files', 'tools', 'problems']) {
      const reply = parse(await runTraceTool('trace_figures', { topic }));
      expect(reply.error, topic).toBeUndefined();
      expect(reply.topic).toBe(topic);
    }
  });

  it('lists the failed event under problems', async () => {
    const reply = parse(await runTraceTool('trace_figures', { topic: 'problems' }));
    expect(JSON.stringify(reply)).toContain('Check the tools');
  });

  it('refuses trace_find with no words, and still finds with words', async () => {
    expect(parse(await runTraceTool('trace_find', { words: '   ' })).error).toMatch(/words/);
    expect(parse(await runTraceTool('trace_find', {})).error).toMatch(/words/);
    expect(parse(await runTraceTool('trace_find', { words: 'tools' }))).not.toHaveProperty('error');
  });

  it('refuses an unknown phase and lists the phases', async () => {
    const reply = parse(await runTraceTool('trace_phase', { phase: 'deploy' }));
    expect(String(reply.error)).toContain('Build');
    expect(String(reply.error)).toContain('Review');
  });

  it('refuses every tool but trace_jobs when no job is open', async () => {
    useTrace.setState({ job: undefined });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ jobs: [] }))));
    expect(parse(await runTraceTool('trace_overview', {})).error).toMatch(/No job is open/);
    expect(parse(await runTraceTool('trace_phase', { phase: 1 })).error).toMatch(/No job is open/);
    expect(parse(await runTraceTool('trace_jobs', {}))).toHaveProperty('jobs');
  });

  it('lists the recorded jobs numbered from 1, newest first', async () => {
    const listed = { source: 'local', tower: 'Flow Tower', project: 'flow-tower', job: '529', start: 2, end: 3, runs: 4, cost: 1.5, failed: 0 };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ jobs: [listed] }))));
    useTrace.setState({ jobs: [] });
    const reply = parse(await runTraceTool('trace_jobs', {}));
    expect(reply.jobs).toEqual([
      { number: 1, label: 'flow-tower #529', project: 'flow-tower', start: 2, runs: 4, cost: 1.5, failed: 0 },
    ]);
  });

  it('lists this tower\'s jobs here first, then its jobs in other projects, and not another tower\'s', async () => {
    useTrace.setState({ jobs: [summary('529', 'Flow Tower', 'flow-tower'), summary('600', 'Flow Tower', 'other-repo'), summary('700', 'Other', 'flow-tower')] });
    const reply = parse(await runTraceTool('trace_jobs', {}));
    expect(reply.jobs).toEqual([
      { number: 1, label: 'flow-tower #529', project: 'flow-tower', start: 1, runs: 1, cost: 0, failed: 0 },
      { number: 2, label: 'other-repo #600', project: 'other-repo', start: 1, runs: 1, cost: 0, failed: 0 },
    ]);
  });

  it('says nothing is recorded for the tower when it has no job and no opened file', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ jobs: [] }))));
    useTrace.setState({ jobs: [] });
    expect(parse(await runTraceTool('trace_jobs', {}))).toEqual({ jobs: [], opened: [], note: 'Nothing is recorded for Flow Tower.' });
  });

  it('refuses to open another tower\'s job and names that tower', async () => {
    useTrace.setState({ jobs: [summary('529', 'Flow Tower', 'flow-tower'), summary('700', 'Other', 'flow-tower')] });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(job))));
    const reply = parse(await runTraceTool('trace_open_job', { job: '700' }));
    expect(reply.error).toBe('job flow-tower #700 belongs to the tower Other: open that tower first with open_project');
  });

  it('opens an imported file of this tower by its title', async () => {
    const imported = { id: 'job-imp', title: 'Imported plan', tower: 'Flow Tower', phases: [] } as unknown as TraceJob;
    useTrace.setState({ jobs: [], opened: [{ job: imported, from: 'a file', made: 0, texts: {} }] });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ jobs: [] }))));
    const reply = parse(await runTraceTool('trace_open_job', { job: 'Imported plan' }));
    expect(reply).not.toHaveProperty('error');
    expect(useTrace.getState().job).toBe(imported);
  });

  it('answers navigate to trace with done and the note when no job is recorded', async () => {
    const { loadLibrary } = await import('../src/core/loader');
    const { useStore } = await import('../src/app/store');
    vi.stubGlobal('location', { search: '' });
    useStore.getState().setWorkspace((await loadLibrary(['examples/dev-squad'])).workspace);
    useTrace.setState({ job: undefined, jobs: [] });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ jobs: [] }))));
    expect(parse(await runToolAsync('navigate', { to: 'trace' }))).toEqual({ done: 'trace', note: 'Nothing is recorded for Flow Tower.' });
  });

  it('keeps the named roles visible and hides the others', async () => {
    const run = { agent: 'reviewer', inputs: [], steps: [], files: [], findings: [] };
    const twoRoles = {
      id: 'job-3',
      phases: [{ name: 'Review', kind: 'review', events: [{ ...event('r1', 'Check', 0), run }, event('c1', 'Write', 2000)] }],
    } as unknown as TraceJob;
    useTrace.setState({ job: twoRoles });
    const reply = parse(await runTraceTool('trace_view', { do: 'only_roles', roles: ['reviewer'] }));
    expect([...useTrace.getState().hidden]).toEqual(['coder']);
    expect(reply.filters).toEqual({ roles_hidden: ['coder'], picked: 0, search: '' });
  });

  it('refuses a role the job does not have, changes nothing, and lists the roles', async () => {
    const run = { agent: 'reviewer', inputs: [], steps: [], files: [], findings: [] };
    const twoRoles = {
      id: 'job-4',
      phases: [{ name: 'Review', kind: 'review', events: [{ ...event('r2', 'Check', 0), run }, event('c2', 'Write', 2000)] }],
    } as unknown as TraceJob;
    useTrace.setState({ job: twoRoles, hidden: new Set(['coder']) });
    const reply = parse(await runTraceTool('trace_view', { do: 'only_roles', roles: ['nobody'] }));
    expect(String(reply.error)).toContain('reviewer');
    expect(String(reply.error)).toContain('coder');
    expect([...useTrace.getState().hidden]).toEqual(['coder']);
  });

  it('shows the named phase as the range on screen', async () => {
    await runTraceTool('trace_view', { do: 'show_phases', phase: 'review' });
    const { phase, range } = useTrace.getState();
    expect(phase).toBe(1);
    expect(range[0]).toBeGreaterThan(0);
    expect(range[1]).toBe(1);
  });

  it('refuses a show_phases range that ends before it starts, and moves nothing', async () => {
    const threePhases = {
      id: 'job-6',
      phases: [
        { name: 'Build', kind: 'work', events: [event('p1', 'Write', 0)] },
        { name: 'Review', kind: 'review', events: [event('p2', 'Check', 2000)] },
        { name: 'Ship', kind: 'work', events: [event('p3', 'Push', 4000)] },
      ],
    } as unknown as TraceJob;
    useTrace.setState({ job: threePhases });
    const reply = parse(await runTraceTool('trace_view', { do: 'show_phases', phase: 3, to_phase: 1 }));
    expect(String(reply.error)).toContain('Build');
    expect(String(reply.error)).toContain('Ship');
    expect(useTrace.getState().phase).toBeUndefined();
    expect(useTrace.getState().range).toEqual([0, 1]);
  });

  it('opens the next event that is a problem', async () => {
    const reply = parse(await runTraceTool('trace_view', { do: 'next_problem' }));
    expect(useTrace.getState().event).toBe('e3');
    expect(reply.event).toBe(3);
  });

  it('starts and pauses the replay', async () => {
    await runTraceTool('trace_view', { do: 'replay' });
    expect(useTrace.getState().playing).toBe(true);
    await runTraceTool('trace_view', { do: 'pause' });
    expect(useTrace.getState().playing).toBe(false);
  });

  it('opens a job by its number in trace_jobs and by its issue number', async () => {
    const fetched = vi.fn(async (_url: string) => new Response(JSON.stringify(job)));
    vi.stubGlobal('fetch', fetched);
    useTrace.setState({ jobs: [summary('529', 'Flow Tower', 'flow-tower'), summary('530', 'Flow Tower', 'flow-tower')] });
    await runTraceTool('trace_open_job', { job: 2 });
    expect(String(fetched.mock.calls[0][0])).toContain('job=530');
    await runTraceTool('trace_open_job', { job: '529' });
    expect(String(fetched.mock.calls[1][0])).toContain('job=529');
  });

  describe('trace_text', () => {
    const textJob = {
      id: 'job-2',
      title: 'Flow Tower #529',
      phases: [
        {
          name: 'Build',
          kind: 'work',
          events: [
            {
              ...event('t1', 'Write tools', 0),
              run: { agent: 'coder', inputs: [{ name: 'prompt', text: { hash: 'h-prompt' } }], report: { hash: 'h-report' }, steps: [], files: [], findings: [] },
            },
          ],
        },
      ],
    } as unknown as TraceJob;

    it('reads the text the opened file carries, without a request', async () => {
      const fetched = vi.fn(async () => new Response('from the server'));
      vi.stubGlobal('fetch', fetched);
      const entry = { job: textJob, from: 'a file', made: 0, texts: { 'h-prompt': 'Write the tools.' } };
      useTrace.setState({ job: textJob, opened: [entry] });
      const reply = parse(await runTraceTool('trace_text', { event: 1, which: 'prompt' }));
      expect(reply).toEqual({ event: 1, which: 'prompt', text: 'Write the tools.', truncated: false });
      expect(fetched).not.toHaveBeenCalled();
    });

    it('reads the task input as the prompt when the run also has a role and skills', async () => {
      const taskJob = {
        id: 'job-5',
        title: 'Flow Tower #529',
        phases: [{
          name: 'Build',
          kind: 'work',
          events: [{
            ...event('t5', 'Write tools', 0),
            run: {
              agent: 'coder',
              inputs: [
                { name: 'role', text: { hash: 'h-role' } },
                { name: 'skills', text: { hash: 'h-skills' } },
                { name: 'task', text: { hash: 'h-task' } },
              ],
              steps: [],
              files: [],
              findings: [],
            },
          }],
        }],
      } as unknown as TraceJob;
      const entry = { job: taskJob, from: 'a file', made: 0, texts: { 'h-task': 'Write the tools.' } };
      useTrace.setState({ job: taskJob, opened: [entry] });
      const reply = parse(await runTraceTool('trace_text', { event: 1, which: 'prompt' }));
      expect(reply).toEqual({ event: 1, which: 'prompt', text: 'Write the tools.', truncated: false });
    });

    it('cuts a text at 8000 characters and says so', async () => {
      const entry = { job: textJob, from: 'a file', made: 0, texts: { 'h-report': 'x'.repeat(9000) } };
      useTrace.setState({ job: textJob, opened: [entry] });
      const reply = parse(await runTraceTool('trace_text', { event: 1, which: 'report' }));
      expect(String(reply.text)).toHaveLength(8000);
      expect(reply.truncated).toBe(true);
    });

    it('redacts a secret in the opened text before it is read out', async () => {
      const key = ['sk', 'abcdefghijklmnop'].join('-');
      const entry = { job: textJob, from: 'a file', made: 0, texts: { 'h-report': `token ${key} end` } };
      useTrace.setState({ job: textJob, opened: [entry] });
      const reply = parse(await runTraceTool('trace_text', { event: 1, which: 'report' }));
      expect(String(reply.text)).not.toContain(key);
      expect(String(reply.text)).toContain('[redacted]');
    });

    it('says a text is gone when the server no longer has it', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
      useTrace.setState({ job: textJob, opened: [] });
      const reply = parse(await runTraceTool('trace_text', { event: 1, which: 'report' }));
      expect(String(reply.error)).toContain('14 days');
    });
  });
});
