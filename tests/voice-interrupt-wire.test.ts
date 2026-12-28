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

/** One page: /api/voice answers the config and the transcript in `heard`, the chat streams a short reply, /speak echoes the text. */
const page = { heard: '', uploads: 0, chats: 0, made: [] as FakeAudio[] };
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
    if (url === '/api/voice') { page.uploads++; return Response.json({ text: page.heard }); }
    if (url === '/api/voice/chat') { page.chats++; return sse('Ecco.'); }
    return new Response(new Blob([JSON.parse(init!.body as string).text as string]));
  });
});

const clip = (at = performance.now()) => mic.events!.clip(new Blob(['clip']), { from: at - 300, to: at });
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

afterEach(() => {
  if (useVoice.getState().status !== 'off') useVoice.getState().toggle();
  usePrefs.getState().set({ voiceInterrupt: true });
  page.heard = ''; page.uploads = 0; page.chats = 0; page.made.length = 0;
});

describe('talking over a reply (#518)', () => {
  it('pauses the reply at once when the user starts talking, before any upload answers', async () => {
    await listen();
    const audio = await speakReply();
    mic.events!.voice!();
    expect(audio.paused).toBe(true);
    expect(page.uploads).toBe(0);
    expect(agent.isSpeaking()).toBe(true);
  });

  it('a real sentence cuts the reply and is handled by the agent', async () => {
    await listen();
    const audio = await speakReply();
    mic.events!.voice!();
    mic.events!.speaking(false);
    page.heard = 'Dimmi di più sul livello';
    clip();
    await vi.waitFor(() => expect(useVoice.getState().did).toBe('Ecco.'));
    expect(audio.paused).toBe(true);
    expect(page.chats).toBe(1);
  });

  it('"ok" resumes the same audio and sends nothing to the agent', async () => {
    await listen();
    const audio = await speakReply();
    mic.events!.voice!();
    mic.events!.speaking(false);
    page.heard = 'ok';
    clip();
    await vi.waitFor(() => expect(audio.paused).toBe(false));
    await vi.waitFor(() => expect(page.uploads).toBe(1));
    expect(page.made).toHaveLength(1);
    expect(page.chats).toBe(0);
  });

  it('"no aspetta  Grazie." stops the reply, shows Stopped and sends nothing to the agent', async () => {
    await listen();
    const audio = await speakReply();
    mic.events!.voice!();
    mic.events!.speaking(false);
    page.heard = 'no aspetta  Grazie.';
    clip();
    await vi.waitFor(() => expect(useVoice.getState().did).toBe('Stopped'));
    expect(audio.paused).toBe(true);
    expect(page.chats).toBe(0);
  });

  it('an echo of the reply resumes the same audio', async () => {
    await listen();
    const audio = await speakReply();
    mic.events!.voice!();
    mic.events!.speaking(false);
    page.heard = 'una frase lunga da ascoltare';
    clip();
    await vi.waitFor(() => expect(audio.paused).toBe(false));
    expect(page.chats).toBe(0);
  });

  it('with "Interrupt by voice" off, voice() pauses nothing and a clip over the reply is not uploaded', async () => {
    usePrefs.getState().set({ voiceInterrupt: false });
    await listen();
    const audio = await speakReply();
    mic.events!.voice!();
    expect(audio.paused).toBe(false);
    clip();
    await new Promise((done) => setTimeout(done, 20)); // a clip that were uploaded would be by now
    expect(page.uploads).toBe(0);
    expect(audio.paused).toBe(false);
  });
});

describe('talking over a flowing general tour (#518)', () => {
  /** Starts the overview on the open tower and lets its intro end, so the first layer's sentence is playing. */
  const startTour = async () => {
    useVoice.getState().run('panoramica guidata');
    await vi.waitFor(() => expect(page.made.at(-1)?.paused).toBe(false));
    page.made.at(-1)!.onended?.();
    const { useStore } = await import('../src/app/store');
    await vi.waitFor(() => expect(useStore.getState().focusedLayer).toBe(0));
    return useStore;
  };
  /** The user speaks a clip: its words arrive as the transcript, after the reply was held and resumed or cut. */
  const say = async (words: string) => {
    mic.events!.voice!();
    mic.events!.speaking(false);
    page.heard = words;
    clip();
  };

  it('a question keeps the tour running in place: no "Tour finished", the focused layer does not move', async () => {
    await listen();
    const useStore = await startTour();
    const before = useStore.getState().focusedLayer;
    const shown: string[] = [];
    const unsub = useVoice.subscribe((s) => shown.push(s.did ?? ''));
    await say('Dimmi di più sul livello');
    await vi.waitFor(() => expect(useVoice.getState().did).toBe('Ecco.'));
    unsub();
    expect(shown).not.toContain('Tour finished');
    expect(useStore.getState().focusedLayer).toBe(before);
  });

  it('"avanti" over the flowing tour goes to the next layer, and the tour is still running', async () => {
    await listen();
    const useStore = await startTour();
    await say('avanti');
    const tour = await import('../src/app/voice/tour');
    await vi.waitFor(() => expect(useStore.getState().focusedLayer).toBe(1));
    expect(tour.isTouring()).toBe(true);
  });
});
