import { beforeAll, describe, expect, it, vi } from 'vitest';
import { onset } from '../src/app/voice/takes';

let agent: typeof import('../src/app/voice/agent');
beforeAll(async () => {
  vi.stubGlobal('location', { search: '' }); // the store reads URL parameters at import
  agent = await import('../src/app/voice/agent');
});

/** A player that plays until the test ends the sentence (onended), and records each sentence it was given. */
const fakePage = () => {
  const made: { onended: (() => void) | null; currentTime: number; paused: boolean }[] = [];
  class FakeAudio {
    onended: (() => void) | null = null;
    currentTime = 0;
    paused = true;
    constructor(readonly src: string) { made.push(this); }
    async play() { this.paused = false; }
    pause() { this.paused = true; }
  }
  vi.stubGlobal('Audio', FakeAudio);
  let n = 0;
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => `blob:${++n}`, revokeObjectURL: () => {} }));
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => new Response(new Blob([JSON.parse(init.body as string).text])));
  return made;
};

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

describe('holding a reply while the user talks', () => {
  it('pauses the sentence at once and keeps the reply active', async () => {
    const made = fakePage();
    agent.newReply();
    let heard = 0;
    agent.say('Una frase lunga.', () => heard++);
    await vi.waitFor(() => expect(heard).toBe(1));
    agent.holdSpeaking();
    expect(made[0].paused).toBe(true);
    expect(agent.isSpeaking()).toBe(true);
    agent.stopSpeaking();
  });

  it('resumes 300 ms back in the sentence, without calling onPlay again', async () => {
    const made = fakePage();
    agent.newReply();
    let heard = 0;
    agent.say('Una frase lunga.', () => heard++);
    await vi.waitFor(() => expect(heard).toBe(1));
    made[0].currentTime = 1;
    agent.holdSpeaking();
    agent.resumeSpeaking();
    expect(made[0].currentTime).toBeCloseTo(0.7);
    expect(made[0].paused).toBe(false);
    expect(heard).toBe(1);
    agent.stopSpeaking();
  });

  it('starts a sentence said while held only on resume', async () => {
    const made = fakePage();
    agent.newReply();
    let heard = 0;
    agent.say('Prima frase.', () => heard++);
    await vi.waitFor(() => expect(heard).toBe(1));
    agent.holdSpeaking();
    agent.say('Frase durante la pausa.');
    await pause(20);
    expect(made).toHaveLength(1);
    agent.resumeSpeaking();
    await vi.waitFor(() => expect(made).toHaveLength(1));
    made[0].onended?.();
    await vi.waitFor(() => expect(made).toHaveLength(2));
    agent.stopSpeaking();
  });

  it('stopSpeaking() while held ends the reply, and the next one plays normally', async () => {
    const made = fakePage();
    agent.newReply();
    agent.say('Una frase lunga.');
    await vi.waitFor(() => expect(made).toHaveLength(1));
    agent.holdSpeaking();
    agent.stopSpeaking();
    expect(agent.isSpeaking()).toBe(false);
    let heard = false;
    agent.say('Nuova risposta.', () => { heard = true; });
    await vi.waitFor(() => expect(heard).toBe(true));
    expect(agent.isSpeaking()).toBe(true);
    agent.stopSpeaking();
  });

  it('newReply() keeps a hold: the next reply waits for resumeSpeaking()', async () => {
    const made = fakePage();
    agent.newReply();
    agent.say('Una frase lunga.');
    await vi.waitFor(() => expect(made).toHaveLength(1));
    agent.holdSpeaking();
    agent.newReply();
    agent.say('Nuova risposta.');
    await pause(20);
    expect(made).toHaveLength(1);
    agent.resumeSpeaking();
    await vi.waitFor(() => expect(made).toHaveLength(2));
    agent.stopSpeaking();
  });

  it('drained() waits through a hold and resolves when the sentence ends after resume', async () => {
    const made = fakePage();
    agent.newReply();
    agent.say('Una frase lunga.');
    await vi.waitFor(() => expect(made).toHaveLength(1));
    agent.holdSpeaking();
    let done = false;
    void agent.drained().then(() => { done = true; });
    await pause(20);
    expect(done).toBe(false);
    agent.resumeSpeaking();
    made[0].onended?.();
    await vi.waitFor(() => expect(done).toBe(true));
    expect(agent.isSpeaking()).toBe(false);
  });
});

describe('voice onset', () => {
  it('is false with 3 loud ticks of the last 6', () => {
    expect(onset([true, true, true, false, false, false])).toBe(false);
  });

  it('is true with 4 loud ticks of the last 6', () => {
    expect(onset([false, true, true, false, true, true])).toBe(true);
  });
});
