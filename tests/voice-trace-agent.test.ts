import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadLibrary } from '../src/core/loader';
import type { TraceJob } from '../src/core/trace';

/** The voice agent in Trace and Analysis (#529): the tools and the prompt follow the space on screen. */
describe('voice agent in Trace and Analysis (#529)', () => {
  let converse: typeof import('../src/app/voice/agent').converse;
  let followSentence: typeof import('../src/app/voice/follow').followSentence;
  let useStore: typeof import('../src/app/store').useStore;
  let useTrace: typeof import('../src/app/trace/store').useTrace;
  let requests: { messages: { role: string; content?: string }[]; tools: { function: { name: string } }[] }[];
  let replies: Response[];
  const job = { id: 'job-1', phases: [] } as unknown as TraceJob;
  const sse = (...chunks: object[]) => new Response(
    [...chunks.map((c) => `data: ${JSON.stringify(c)}\n`), 'data: [DONE]\n'].join(''),
  );
  const text = (content: string) => ({ choices: [{ delta: { content } }] });
  const call = (name: string, args: object) => ({
    choices: [{ delta: { tool_calls: [{ index: 0, id: `call-${name}`, function: { name, arguments: JSON.stringify(args) } }] } }],
  });
  const names = (i: number) => requests[i].tools.map((t) => t.function.name);

  beforeAll(async () => {
    vi.stubGlobal('location', { search: '' });
    vi.stubGlobal('window', new EventTarget());
    ({ useStore } = await import('../src/app/store'));
    ({ useTrace } = await import('../src/app/trace/store'));
    ({ converse } = await import('../src/app/voice/agent'));
    ({ followSentence } = await import('../src/app/voice/follow'));
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    useStore.getState().setWorkspace(workspace);
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (!String(url).startsWith('/api/voice/chat')) throw new Error(`unexpected ${url}`);
      requests.push(JSON.parse(init.body as string));
      return replies.shift() ?? sse(text('Done.'));
    });
  });

  beforeEach(() => {
    requests = [];
    replies = [];
    useStore.getState().showLibrary(false);
    useStore.getState().select(undefined);
    useTrace.setState({ space: 'tower', job: undefined });
  });

  it('sends the tower tools in the tower, never more than 20', async () => {
    await converse('what is on screen?');
    expect(names(0)).toContain('navigate');
    expect(names(0).some((n) => n.startsWith('trace_'))).toBe(false);
    expect(names(0).length).toBeLessThanOrEqual(20);
  });

  it('sends the job tools in Trace, never more than 20', async () => {
    useTrace.setState({ space: 'trace', job });
    await converse('what did the coder do?');
    expect(names(0)).toEqual(expect.arrayContaining(['trace_overview', 'trace_phase', 'trace_event', 'screen', 'navigate']));
    expect(names(0)).not.toContain('node_info');
    expect(names(0).length).toBeLessThanOrEqual(20);
  });

  it('switches to the job tools at the step after navigate to trace', async () => {
    useTrace.setState({ job });
    replies.push(sse(call('navigate', { to: 'trace' })), sse(text('Opened the job.')));
    await converse('show me the runs');
    expect(names(0)).toContain('node_info');
    expect(names(1)).toContain('trace_phase');
    expect(names(1)).not.toContain('node_info');
    expect(useTrace.getState().space).toBe('trace');
  });

  it('sends the Trace prompt only outside the tower, at the step it applies to', async () => {
    const trace = (i: number) => requests[i].messages.some((m) => m.role === 'system' && m.content?.startsWith('The screen now shows one recorded job'));
    await converse('what is on screen?');
    expect(trace(0)).toBe(false);
    useTrace.setState({ space: 'trace', job });
    await converse('what did the coder do?');
    expect(trace(1)).toBe(true);
  });

  it('does not select a node from a sentence while Trace is on screen', () => {
    useStore.getState().select(undefined);
    useStore.getState().focusLayer(0);
    useTrace.setState({ space: 'trace', job });
    followSentence('Triage handles the intake.', ['list_layers']);
    expect(useStore.getState().selected).toBeUndefined();
  });

  it('still selects the node a sentence names on the tower', () => {
    useTrace.setState({ space: 'tower', job: undefined });
    followSentence('Triage handles the intake.', ['list_layers']);
    expect(useStore.getState().selected).toBe('intake.triage');
  });
});
