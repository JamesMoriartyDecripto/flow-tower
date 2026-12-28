import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { MicEvents } from '../src/app/voice/mic';

const mic = vi.hoisted(() => ({ events: undefined as MicEvents | undefined }));
vi.mock('../src/app/voice/mic', () => ({
  openMic: async (events: MicEvents) => { mic.events = events; return { close() {} }; },
}));
vi.mock('../src/app/voice/wav', () => ({ toWav: async (blob: Blob) => blob }));

let useVoice: typeof import('../src/app/voice/voice').useVoice;
let usePrefs: typeof import('../src/app/settings').usePrefs;
let useStore: typeof import('../src/app/store').useStore;
beforeAll(async () => {
  vi.stubGlobal('location', { search: '' }); // the store reads URL parameters at import
  ({ useVoice } = await import('../src/app/voice/voice'));
  ({ usePrefs } = await import('../src/app/settings'));
  ({ useStore } = await import('../src/app/store'));
  const { loadLibrary } = await import('../src/core/loader');
  const { workspace } = await loadLibrary(['examples/dev-squad']);
  useStore.getState().setWorkspace(workspace);
  useStore.getState().openProject(workspace.projects[0]);
});

/** What the fake server was asked, in order: each entry is a route name, so a test can check the order against the clip. */
const page = {
  heard: {} as Record<string, string>,
  uploads: 0,
  decides: 0,
  chats: 0,
  chatFailures: 0,
  calls: [] as string[],
  verdict: { action: 'ask_agent', p: 0.1 } as Record<string, unknown>,
};
class FakeAudio {
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  currentTime = 0;
  paused = true;
  constructor(readonly src: string) {}
  async play() { this.paused = false; }
  pause() { this.paused = true; }
}
class FakeReader {
  result: string | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readAsDataURL(blob: Blob) {
    void blob.text().then((t) => { this.result = `data:audio/webm;base64,${btoa(t)}`; this.onload?.(); });
  }
}
const sse = (content: string) => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`);
beforeAll(() => {
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('FileReader', FakeReader);
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }));
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url === '/api/voice' && !init) return Response.json({ cloud: true, agent: 'chat-model', decision: 'decide-model', threshold: 0.8, model: 'stt-model' });
    if (url === '/api/voice') {
      if (init!.signal?.aborted) throw new DOMException('The upload was dropped', 'AbortError');
      page.uploads++;
      const said = atob(JSON.parse(init!.body as string).audio);
      return Response.json({ text: page.heard[said] ?? '' });
    }
    if (url === '/api/voice/decide') {
      page.decides++;
      page.calls.push('decide');
      if (init!.signal?.aborted) throw new DOMException('The decision was dropped', 'AbortError');
      return Response.json(page.verdict);
    }
    if (url === '/api/voice/chat') {
      page.chats++;
      page.calls.push('chat');
      if (init!.signal?.aborted) throw new DOMException('The turn was dropped', 'AbortError');
      if (page.chatFailures > 0) { page.chatFailures--; return Response.json({ error: 'upstream' }, { status: 502 }); }
      return sse('Ecco.');
    }
    return new Response(new Blob(['']));
  });
});

const at = (end = performance.now()) => ({ from: end - 300, to: end });
const clip = () => { page.calls.push('clip'); mic.events!.clip(new Blob(['clip']), at()); };
const early = () => mic.events!.early!(new Blob(['early']), at());
const listen = async () => {
  useVoice.getState().toggle();
  await vi.waitFor(() => expect(useVoice.getState().status).toBe('listening'));
};
/** Lets every queued request settle, so a result that would have been handled is handled before the check. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

afterEach(() => {
  if (useVoice.getState().status !== 'off') useVoice.getState().toggle();
  usePrefs.getState().set({ voiceInterrupt: true });
  page.heard = {}; page.uploads = 0; page.decides = 0; page.chats = 0; page.chatFailures = 0; page.calls = [];
  page.verdict = { action: 'ask_agent', p: 0.1 };
});

describe('an early copy prepares the decision and the first chat step (#553)', () => {
  it('a question with an early copy asks the decision and the chat before the clip, and is answered once', async () => {
    await listen();
    page.heard = { early: 'come funziona il flusso?', clip: 'come funziona il flusso?' };
    early();
    await vi.waitFor(() => expect(page.calls).toEqual(['decide', 'chat']));
    clip();
    await vi.waitFor(() => expect(useVoice.getState().did).toBe('Ecco.'));
    expect(page.calls).toEqual(['decide', 'chat', 'clip']);
    expect(page.decides).toBe(1);
    expect(page.chats).toBe(1);
  });

  it('a decision that acts aborts the chat call, and its action runs once, after the clip', async () => {
    await listen();
    page.verdict = { action: 'overview', p: 0.99, model: 'decide-model' };
    page.heard = { early: 'com\'è organizzata la torre?', clip: 'com\'è organizzata la torre?' };
    early();
    await vi.waitFor(() => expect(page.calls).toEqual(['decide', 'chat']));
    clip();
    await vi.waitFor(() => expect(useVoice.getState().heard).toBe('com\'è organizzata la torre?'));
    await settle();
    expect(page.chats).toBe(1);
    expect(page.calls).toEqual(['decide', 'chat', 'clip']);
    expect(useVoice.getState().did).not.toBe('Ecco.');
  });

  it('goesOn aborts both the decision and the chat, and the full phrase asks again', async () => {
    await listen();
    page.heard = { early: 'come funziona', clip: 'come funziona il flusso?' };
    early();
    await vi.waitFor(() => expect(page.calls).toEqual(['decide', 'chat']));
    mic.events!.goesOn!();
    clip();
    await vi.waitFor(() => expect(useVoice.getState().did).toBe('Ecco.'));
    expect(page.decides).toBe(2);
    expect(page.chats).toBe(2);
  });

  it('a phrase the parser does not know is prepared too, and answered once', async () => {
    await listen();
    page.heard = { early: 'voglio vedere la parte dei controlli', clip: 'voglio vedere la parte dei controlli' };
    early();
    await vi.waitFor(() => expect(page.calls).toEqual(['decide', 'chat']));
    clip();
    await vi.waitFor(() => expect(useVoice.getState().did).toBe('Ecco.'));
    expect(page.calls).toEqual(['decide', 'chat', 'clip']);
    expect(page.decides).toBe(1);
    expect(page.chats).toBe(1);
  });

  it('a phrase the parser knows, with an early copy, prepares nothing and runs once after the clip', async () => {
    await listen();
    page.heard = { early: 'vai al livello 2', clip: 'vai al livello 2' };
    early();
    await vi.waitFor(() => expect(page.uploads).toBe(1));
    await settle();
    expect(page.calls).toEqual([]);
    clip();
    await vi.waitFor(() => expect(useVoice.getState().heard).toBe('vai al livello 2'));
    await settle();
    expect(page.calls).toEqual(['clip']);
    expect(page.decides).toBe(0);
    expect(page.chats).toBe(0);
  });

  it('a known command prepares nothing', async () => {
    await listen();
    page.heard = { early: 'chiudi il file', clip: 'chiudi il file' };
    early();
    await vi.waitFor(() => expect(page.uploads).toBe(1));
    await settle();
    expect(page.calls).toEqual([]);
    clip();
    await vi.waitFor(() => expect(useVoice.getState().heard).toBe('chiudi il file'));
  });

  it('a node selected between the early copy and the clip makes the calls again', async () => {
    await listen();
    page.heard = { early: 'come funziona il flusso?', clip: 'come funziona il flusso?' };
    early();
    await vi.waitFor(() => expect(page.calls).toEqual(['decide', 'chat']));
    const node = Object.values(useStore.getState().workspace!.towers)[0].layers[0].nodes[0];
    useStore.getState().select(node.key);
    clip();
    await vi.waitFor(() => expect(useVoice.getState().did).toBe('Ecco.'));
    expect(page.decides).toBe(2);
    expect(page.chats).toBe(2);
  });

  it('a question with no early copy asks the decision and the chat together, before either answers, and is answered once', async () => {
    await listen();
    page.heard = { clip: 'come funziona il flusso?' };
    clip();
    await vi.waitFor(() => expect(page.calls).toEqual(['clip', 'decide', 'chat']));
    await vi.waitFor(() => expect(useVoice.getState().did).toBe('Ecco.'));
    expect(page.decides).toBe(1);
    expect(page.chats).toBe(1);
  });

  it('a decision that acts on a clip with no early copy cancels the chat call and acts once', async () => {
    await listen();
    page.verdict = { action: 'overview', p: 0.99, model: 'decide-model' };
    page.heard = { clip: 'com\'è organizzata la torre?' };
    clip();
    await vi.waitFor(() => expect(useVoice.getState().heard).toBe('com\'è organizzata la torre?'));
    await settle();
    expect(page.calls).toEqual(['clip', 'decide', 'chat']);
    expect(page.decides).toBe(1);
    expect(useVoice.getState().did).not.toBe('Ecco.');
  });

  it('a chat opening that answers 502 is asked again and the answer arrives', async () => {
    await listen();
    page.chatFailures = 1;
    page.heard = { early: 'come funziona il flusso?', clip: 'come funziona il flusso?' };
    early();
    await vi.waitFor(() => expect(page.chats).toBe(1));
    clip();
    await vi.waitFor(() => expect(useVoice.getState().did).toBe('Ecco.'));
    expect(page.chats).toBe(2);
    expect(useVoice.getState().error).toBeUndefined();
  });
});
