import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadLibrary } from '../src/core/loader';

/** A turn always ends with an answer: the step cap asks for one, and no turn ends on a silent placeholder (#518). */
describe('voice turn answers (#518)', () => {
  let converse: typeof import('../src/app/voice/turn').converse;
  let forget: typeof import('../src/app/voice/turn').forget;
  let openTurn: typeof import('../src/app/voice/turn').openTurn;
  let posts: { messages: { role: string; content?: string; tool_call_id?: string }[]; tools: unknown[]; answer: boolean }[] = [];
  let script: (step: number) => { content?: string; tool?: string };
  let rejectNext = 0;

  const sse = (lines: object[]) => new Response(
    lines.map((l) => `data: ${JSON.stringify(l)}\n\n`).join('') + 'data: [DONE]\n\n',
    { headers: { 'Content-Type': 'text/event-stream' } },
  );

  beforeAll(async () => {
    vi.stubGlobal('location', { search: '' });
    vi.stubGlobal('window', new EventTarget());
    const store = await import('../src/app/store');
    ({ converse, forget, openTurn } = await import('../src/app/voice/turn'));
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    store.useStore.getState().setWorkspace(workspace);
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (!url.endsWith('/api/voice/chat')) throw new Error(`unexpected ${url}`);
      const body = JSON.parse(init.body as string);
      posts.push(body);
      if (rejectNext-- > 0) throw new TypeError('network down');
      const step = posts.length;
      const { content, tool } = script(step);
      const delta: Record<string, unknown> = {};
      if (content) delta.content = content;
      if (tool) delta.tool_calls = [{ index: 0, id: `call${step}`, function: { name: tool, arguments: '{}' } }];
      return sse([{ choices: [{ delta }] }]);
    });
  });

  it('answers on the sixth step after five tool steps, with the answer-now message only there', async () => {
    forget();
    posts = [];
    script = (step) => (step < 6 ? { tool: 'list_layers' } : { content: 'Ecco.' });
    const turn = await converse('quali sono i layer?');
    expect(turn.reply).toBe('Ecco.');
    expect(posts).toHaveLength(6);
    expect(posts.map((p) => p.answer)).toEqual([false, false, false, false, false, true]);
    const last = posts[5].messages;
    expect(last.at(-1)).toEqual({ role: 'system', content: expect.stringContaining('This is your last step') });
    for (const p of posts.slice(0, 5)) {
      expect(p.messages.some((m) => m.content?.includes('This is your last step'))).toBe(false);
    }
  });

  it('ignores a tool call on the sixth step: the content is the reply and five tools were offered', async () => {
    forget();
    posts = [];
    script = (step) => (step < 6 ? { tool: 'list_layers' } : { content: 'Ecco.', tool: 'list_layers' });
    const turn = await converse('quali sono i layer?');
    expect(turn.reply).toBe('Ecco.');
    expect(posts[5].tools).toEqual(posts[0].tools);
    expect(turn.tools).toEqual(['list_layers', 'list_layers', 'list_layers', 'list_layers', 'list_layers']);
  });

  it('refuses a turn the model never answers, and the failed question leaves no trace in the next turn', async () => {
    forget();
    posts = [];
    script = () => ({ tool: 'list_layers' });
    await expect(converse('domanda senza risposta')).rejects.toThrow(/no answer/);
    expect(posts).toHaveLength(6);

    posts = [];
    script = () => ({ content: 'Ok.' });
    await converse('nuova domanda');
    const texts = posts[0].messages.map((m) => m.content ?? '');
    expect(texts.some((t) => t.includes('domanda senza risposta'))).toBe(false);
    expect(texts).toContain('nuova domanda');
  });

  it('answers from a first step opened before the turn, with one chat call', async () => {
    forget();
    posts = [];
    script = () => ({ content: 'Ecco.' });
    const turn = await converse('quali sono i layer?', {}, undefined, '', openTurn('quali sono i layer?'));
    expect(turn.reply).toBe('Ecco.');
    expect(posts).toHaveLength(1);
  });

  it('sends the opened first step with the same body as a turn asked alone', async () => {
    forget();
    posts = [];
    script = () => ({ content: 'Ok.' });
    await converse('quali sono i layer?');
    const alone = posts[0];
    forget();
    posts = [];
    await converse('quali sono i layer?', {}, undefined, '', openTurn('quali sono i layer?'));
    expect(posts).toHaveLength(1);
    expect(posts[0]).toEqual(alone);
  });

  it('asks the first step again when the opening rejects, and the reply arrives', async () => {
    forget();
    posts = [];
    script = () => ({ content: 'Ecco.' });
    rejectNext = 1;
    const opening = openTurn('quali sono i layer?');
    const turn = await converse('quali sono i layer?', {}, undefined, '', opening);
    expect(turn.reply).toBe('Ecco.');
    expect(posts).toHaveLength(2);
  });

  it('asks nothing again when the opening rejects on an aborted turn', async () => {
    forget();
    posts = [];
    script = () => ({ content: 'Ecco.' });
    rejectNext = 1;
    const stop = new AbortController();
    const opening = openTurn('quali sono i layer?', '', stop.signal);
    stop.abort();
    await expect(converse('quali sono i layer?', {}, stop.signal, '', opening)).rejects.toThrow();
    expect(posts).toHaveLength(1);
  });
});
