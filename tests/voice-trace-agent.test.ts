import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadLibrary } from '../src/core/loader';
import type { TraceJob } from '../src/core/trace';

/** The voice agent in Trace and Analysis (#529): the tools and the prompt follow the space on screen. */
describe('voice agent in Trace and Analysis (#529)', () => {
  let converse: typeof import('../src/app/voice/agent').converse;
  let followSentence: typeof import('../src/app/voice/follow').followSentence;
  let runAny: typeof import('../src/app/voice/toolset').runAny;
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
    ({ runAny } = await import('../src/app/voice/toolset'));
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

  it('refuses a tower tool called in Trace, and a trace tool called in the tower', async () => {
    useTrace.setState({ space: 'trace', job });
    replies.push(sse(call('node_info', { node: 'intake.triage' })), sse(text('Done.')));
    await converse('what is triage?');
    const refused = requests[1].messages.find((m) => m.role === 'tool');
    expect(JSON.parse(refused!.content!)).toEqual({ error: 'node_info is not available on this screen' });
    useTrace.setState({ space: 'tower', job: undefined });
    replies.push(sse(call('trace_text', { which: 'report' })), sse(text('Done.')));
    await converse('read the report');
    const tower = requests[3].messages.find((m) => m.role === 'tool');
    expect(JSON.parse(tower!.content!)).toEqual({ error: 'trace_text is not available on this screen' });
  });

  it('puts the Trace prompt before the user message, not after it', async () => {
    useTrace.setState({ space: 'trace', job });
    await converse('what did the coder do?');
    const messages = requests[0].messages;
    const prompt = messages.findIndex((m) => m.content?.startsWith('The screen now shows one recorded job'));
    expect(prompt).toBeGreaterThanOrEqual(0);
    expect(prompt).toBeLessThan(messages.length - 1);
    expect(messages.at(-1)).toEqual({ role: 'user', content: 'what did the coder do?' });
  });

  it('answers screen with the job on screen, not the tower behind it', async () => {
    const titled = { id: 'job-8', title: 'Flow Tower #529', phases: [] } as unknown as TraceJob;
    useTrace.setState({ space: 'trace', job: titled });
    const reply = await runAny('screen', {});
    expect(reply).toContain('Flow Tower #529');
    expect(reply).not.toContain('"layers"');
  });

  it('redacts a secret in a job title before screen reads it out', async () => {
    const key = ['sk', 'abcdefghijklmnop'].join('-');
    const keyed = { id: 'job-9', title: `Flow Tower ${key}`, phases: [] } as unknown as TraceJob;
    useTrace.setState({ space: 'trace', job: keyed });
    const reply = await runAny('screen', {});
    expect(reply).not.toContain(key);
    expect(reply).toContain('[redacted]');
  });

  it('redacts a secret in an event title before trace_find reads it out', async () => {
    const key = ['sk', 'abcdefghijklmnop'].join('-');
    const keyed = {
      id: 'job-7',
      phases: [{ name: 'Build', kind: 'work', events: [{ id: 'k1', title: `Write tools ${key}`, who: 'coder', kind: 'step', start: 0, end: 1000, failed: false }] }],
    } as unknown as TraceJob;
    useTrace.setState({ space: 'trace', job: keyed });
    const reply = await runAny('trace_find', { words: 'tools' });
    expect(reply).not.toContain(key);
    expect(reply).toContain('[redacted]');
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
