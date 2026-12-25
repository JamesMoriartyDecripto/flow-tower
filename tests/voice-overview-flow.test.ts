import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadLibrary } from '../src/core/loader';
import type { TowerNarration } from '../src/app/voice/narrate-tower';

/** The overview's speech (#518): the sentences queue together when talking over a reply stops it. */
describe('overview speech flows when the user can talk over it (#518)', () => {
  let useStore: typeof import('../src/app/store').useStore;
  let tour: typeof import('../src/app/voice/tour');
  let layerCount: number;
  let queue: { sentence: string; onPlay?: () => void }[];
  let played: { sentence: string; focused?: number }[];
  let captions: string[];

  const intro = 'Intro of the whole tower.';
  const sentenceOf = (i: number) => `Sentence for layer ${i}.`;
  const layers = () => Array.from({ length: layerCount }, (_, i) => sentenceOf(i + 1));

  const narration = (): TowerNarration => ({ intro, layers: layers() });

  /** Plays every queued sentence in order, each one's onPlay running as it starts. */
  const playAll = () => {
    while (queue.length) playOne();
  };
  const playOne = () => {
    const next = queue.shift()!;
    next.onPlay?.();
    played.push({ sentence: next.sentence, focused: useStore.getState().focusedLayer });
  };

  /** The fake speech: say() queues a sentence, and drained() is whatever the test gives the tour. */
  const deps = (drained: () => Promise<void>, interruptible?: boolean) => ({
    narrate: (async () => ({ intro: '', lines: [], rest: undefined })) as unknown as typeof import('../src/app/voice/narrate').narrateLayer,
    narrateTower: (async () => ({ ...narration(), cost: 0, fallback: false })) as unknown as typeof import('../src/app/voice/narrate-tower').narrateTower,
    say: (sentence: string, onPlay?: () => void) => { queue.push({ sentence, onPlay }); },
    drained,
    newReply: () => undefined,
    stopSpeaking: () => { queue = []; },
    spoken: () => true,
    caption: (text: string) => { captions.push(text); },
    keepAlive: () => undefined,
    busy: () => false,
    ...(interruptible !== undefined && { interruptible: () => interruptible }),
  });

  beforeAll(async () => {
    vi.stubGlobal('location', { search: '' });
    ({ useStore } = await import('../src/app/store'));
    tour = await import('../src/app/voice/tour');
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    useStore.getState().setWorkspace(workspace);
    useStore.getState().openProject(workspace.projects[0]);
    layerCount = useStore.getState().workspace!.towers[workspace.projects[0]].layers.length;
  });

  beforeEach(() => {
    vi.useFakeTimers();
    queue = [];
    played = [];
    captions = [];
    useStore.getState().select(undefined);
    useStore.getState().focusLayer(undefined);
    useStore.setState({ library: false });
  });

  afterEach(() => {
    tour.stopTour();
    vi.useRealTimers();
  });

  it('queues the intro and every layer sentence before the first drained() resolves', async () => {
    let queuedAtFirstDrain = -1;
    let drains = 0;
    tour.startTour('overview', deps(async () => {
      drains++;
      if (drains === 1) queuedAtFirstDrain = queue.length;
      playAll();
    }, true), 'en', undefined, true);
    await vi.runAllTimersAsync();
    expect(queuedAtFirstDrain).toBe(layerCount + 1);
    expect(drains).toBe(1);
    expect(played.map((p) => p.sentence)).toEqual([intro, ...layers()]);
  });

  it('focuses each layer as its sentence plays', async () => {
    tour.startTour('overview', deps(async () => playAll(), true), 'en', undefined, true);
    await vi.runAllTimersAsync();
    layers().forEach((sentence, i) => {
      expect(played.find((p) => p.sentence === sentence)?.focused).toBe(i);
    });
  });

  it('without interruptible, drains once per layer as before', async () => {
    let drains = 0;
    tour.startTour('overview', deps(async () => { drains++; playAll(); }), 'en', undefined, true);
    await vi.runAllTimersAsync();
    expect(drains).toBe(layerCount);
    expect(played.map((p) => p.sentence)).toEqual([intro, ...layers()]);
  });

  it('next in a flowing tour restarts from the layer that was playing plus one', async () => {
    let gate: (() => void) | undefined;
    tour.startTour('overview', deps(() => new Promise<void>((r) => { gate = r; }), true), 'en', undefined, true);
    await vi.advanceTimersByTimeAsync(0);
    playOne();
    playOne();
    expect(played.at(-1)?.sentence).toBe(sentenceOf(1));
    tour.tourControl('next');
    await vi.advanceTimersByTimeAsync(0);
    expect(queue.map((q) => q.sentence)).toEqual(layers().slice(1));
    gate?.();
  });
});

/** The echo filter (#518): a clip is judged against the last two sentences that played, not the whole reply. */
describe('echo filter window', () => {
  let agent: typeof import('../src/app/voice/agent');
  const sentences = ['alpha bravo charlie delta.', 'golf hotel india juliet.', 'kilo lima mike november.', 'echo foxtrot golf hotel.'];

  beforeAll(async () => {
    vi.stubGlobal('location', { search: '' });
    agent = await import('../src/app/voice/agent');
  });

  it('hears a clip of the sentence playing as ours, and one said only three sentences back as the user', async () => {
    const made: { onended: (() => void) | null }[] = [];
    class FakeAudio {
      onended: (() => void) | null = null;
      constructor(readonly src: string) { made.push(this); }
      async play() { /* plays until the test ends it */ }
      pause() {}
    }
    vi.stubGlobal('Audio', FakeAudio);
    let n = 0;
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => `blob:${++n}`, revokeObjectURL: () => {} }));
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => new Response(new Blob([JSON.parse(init.body as string).text])));
    agent.newReply();
    for (const s of sentences) agent.say(s);
    for (let i = 0; i < sentences.length; i++) {
      await vi.waitFor(() => expect(made).toHaveLength(i + 1));
      if (i < sentences.length - 1) made[i].onended?.();
    }
    const at = { from: performance.now(), to: performance.now() };
    await vi.waitFor(() => expect(agent.isEcho('echo foxtrot golf hotel', at)).toBe(true));
    expect(agent.isEcho('alpha bravo charlie delta', at)).toBe(false);
    agent.stopSpeaking();
  });
});
