import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { MicEvents } from '../src/app/voice/mic';

const mic = vi.hoisted(() => ({ events: undefined as MicEvents | undefined }));
vi.mock('../src/app/voice/mic', () => ({
  openMic: async (events: MicEvents) => { mic.events = events; return { close() {} }; },
}));
vi.mock('../src/app/voice/wav', () => ({ toWav: async (blob: Blob) => blob }));

let useVoice: typeof import('../src/app/voice/voice').useVoice;
let usePrefs: typeof import('../src/app/settings').usePrefs;
let agent: typeof import('../src/app/voice/agent');
beforeAll(async () => {
  vi.stubGlobal('location', { search: '' }); // the store reads URL parameters at import
  ({ useVoice } = await import('../src/app/voice/voice'));
  ({ usePrefs } = await import('../src/app/settings'));
  agent = await import('../src/app/voice/agent');
  // The agent reads the tower on screen: a loaded project is open.
  const { useStore } = await import('../src/app/store');
  const { loadLibrary } = await import('../src/core/loader');
  const { workspace } = await loadLibrary(['examples/dev-squad']);
  useStore.getState().setWorkspace(workspace);
  useStore.getState().openProject(workspace.projects[0]);
});

/** One page: an upload answers the text keyed by its clip's content (502 for a clip in `failing`), the chat streams a short reply. */
const page = { heard: {} as Record<string, string>, failing: new Set<string>(), uploads: 0, chats: 0, made: [] as FakeAudio[] };
class FakeAudio {
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  currentTime = 0;
  paused = true;
  constructor(readonly src: string) { page.made.push(this); }
  async play() { this.paused = false; }
  pause() { this.paused = true; }
}
/** The browser's FileReader, which the upload uses to base64 a clip; the node test environment has none. */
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
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => `blob:${page.made.length}`, revokeObjectURL: () => {} }));
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url === '/api/voice' && !init) return Response.json({ cloud: true, agent: 'chat-model', model: 'stt-model' });
    if (url === '/api/voice') {
      if (init!.signal?.aborted) throw new DOMException('The upload was dropped', 'AbortError');
      page.uploads++;
      const said = atob(JSON.parse(init!.body as string).audio);
      if (page.failing.has(said)) return Response.json({ error: 'upstream' }, { status: 502 });
      return Response.json({ text: page.heard[said] ?? '' });
    }
    if (url === '/api/voice/chat') { page.chats++; return sse('Ecco.'); }
    return new Response(new Blob([JSON.parse(init!.body as string).text as string]));
  });
});

const at = (end = performance.now()) => ({ from: end - 300, to: end });
const clip = (end?: number) => mic.events!.clip(new Blob(['clip']), at(end));
const early = (end?: number) => mic.events!.early!(new Blob(['early']), at(end));
/** A reply that is speaking now: its first sentence plays on the fake Audio. */
const speakReply = async (sentence = 'Una frase lunga da ascoltare.') => {
  agent.say(sentence);
  await vi.waitFor(() => expect(page.made.at(-1)?.paused).toBe(false));
  return page.made.at(-1)!;
};
const listen = async () => {
  useVoice.getState().toggle();
  await vi.waitFor(() => expect(useVoice.getState().status).toBe('listening'));
};
/** Lets every queued upload settle, so a result that would have been handled is handled before the check. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

afterEach(() => {
  if (useVoice.getState().status !== 'off') useVoice.getState().toggle();
  usePrefs.getState().set({ voiceInterrupt: true });
  page.heard = {}; page.failing.clear(); page.uploads = 0; page.chats = 0; page.made.length = 0;
});

describe('an early copy of the phrase (#553)', () => {
  it('early then clip makes one upload, and the command runs once, only after the clip', async () => {
    await listen();
    page.heard = { early: 'il prossimo', clip: 'il prossimo' };
    early();
    await vi.waitFor(() => expect(page.uploads).toBe(1));
    await settle();
    expect(useVoice.getState().heard).toBeUndefined();
    clip();
    await vi.waitFor(() => expect(useVoice.getState().heard).toBe('il prossimo'));
    expect(page.uploads).toBe(1);
  });

  it('early, goesOn, clip makes two uploads and handles only the text of the second', async () => {
    await listen();
    page.heard = { early: 'il prossimo', clip: 'il prossimo livello' };
    early();
    await vi.waitFor(() => expect(page.uploads).toBe(1));
    mic.events!.goesOn!();
    clip();
    await vi.waitFor(() => expect(useVoice.getState().heard).toBe('il prossimo livello'));
    expect(page.uploads).toBe(2);
  });

  it('an early upload that answers 502 is followed by an upload of the clip, handled with no error shown', async () => {
    await listen();
    page.heard = { clip: 'Dimmi di più' };
    page.failing.add('early');
    early();
    await vi.waitFor(() => expect(page.uploads).toBe(1));
    clip();
    await vi.waitFor(() => expect(useVoice.getState().heard).toBe('Dimmi di più'));
    expect(page.uploads).toBe(2);
    expect(useVoice.getState().error).toBeUndefined();
  });

  it('an early copy over a reply with "Interrupt by voice" off uploads nothing', async () => {
    usePrefs.getState().set({ voiceInterrupt: false });
    await listen();
    await speakReply();
    early(performance.now());
    await settle();
    expect(page.uploads).toBe(0);
  });

  it('uploads the clip as WAV, whatever format it was recorded in', async () => {
    await listen();
    page.heard = { clip: 'il prossimo' };
    const upload = vi.spyOn(globalThis, 'fetch');
    clip();
    await vi.waitFor(() => expect(useVoice.getState().heard).toBe('il prossimo'));
    const sent = upload.mock.calls.filter(([url]) => url === '/api/voice').map(([, init]) => JSON.parse(init!.body as string));
    upload.mockRestore();
    expect(sent.map((body) => body.format)).toEqual(['wav']);
  });

  it('stop() after an early copy handles nothing', async () => {
    await listen();
    page.heard = { early: 'il prossimo' };
    early();
    useVoice.getState().toggle();
    await settle();
    expect(useVoice.getState().heard).toBeUndefined();
    expect(page.chats).toBe(0);
  });
});
