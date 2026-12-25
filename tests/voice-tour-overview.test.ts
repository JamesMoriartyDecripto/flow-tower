import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadLibrary } from '../src/core/loader';
import type { TowerNarration } from '../src/app/voice/narrate-tower';

/** The overview tour (#518) on the real dev-squad tower: fake speech, fake narration, fake timers. */
describe('guided tour overview (#518)', () => {
  let useStore: typeof import('../src/app/store').useStore;
  let tour: typeof import('../src/app/voice/tour');
  let layerCount: number;
  let towerName: string;
  let asks: { details?: boolean }[];
  let narrateCalls: { index: number; details?: boolean }[];
  let captions: string[];
  let queue: { sentence: string; onPlay?: () => void }[];
  /** What each sentence saw when it started to play, in order. */
  let played: { sentence: string; focused?: number; selected?: string; hovered?: string }[];
  let spoken: boolean;

  const intro = 'Intro of the whole tower.';
  const sentenceOf = (i: number) => `Sentence for layer ${i}.`;

  const narration = (): TowerNarration => ({
    intro,
    layers: Array.from({ length: layerCount }, (_, i) => sentenceOf(i + 1)),
  });

  /** Plays the queued sentences in order, each one's onPlay running as it starts. */
  const playQueue = async () => {
    while (queue.length) {
      const next = queue.shift()!;
      next.onPlay?.();
      const s = useStore.getState();
      played.push({ sentence: next.sentence, focused: s.focusedLayer, selected: s.selected, hovered: s.hovered });
    }
  };

  const deps = () => ({
    narrate: (async (_tower: unknown, index: number, opts: { details?: boolean }) => {
      narrateCalls.push({ index, details: opts.details });
      return { intro: '', lines: [], rest: undefined, details: true };
    }) as unknown as typeof import('../src/app/voice/narrate').narrateLayer,
    narrateTower: (async (_tower: unknown, opts: { said: string }) => {
      asks.push({ details: undefined });
      return { ...narration(), cost: 0, fallback: false, said: opts.said };
    }) as unknown as typeof import('../src/app/voice/narrate-tower').narrateTower,
    say: (sentence: string, onPlay?: () => void) => { queue.push({ sentence, onPlay }); },
    drained: async () => { await playQueue(); },
    newReply: () => undefined,
    stopSpeaking: () => undefined,
    spoken: () => spoken,
    caption: (text: string) => { captions.push(text); },
    keepAlive: () => undefined,
    busy: () => false,
  });

  beforeAll(async () => {
    vi.stubGlobal('location', { search: '' });
    ({ useStore } = await import('../src/app/store'));
    tour = await import('../src/app/voice/tour');
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    useStore.getState().setWorkspace(workspace);
    useStore.getState().openProject(workspace.projects[0]);
    const t = useStore.getState().workspace!.towers[workspace.projects[0]];
    layerCount = t.layers.length;
    towerName = t.name;
  });

  beforeEach(() => {
    vi.useFakeTimers();
    asks = [];
    narrateCalls = [];
    captions = [];
    queue = [];
    played = [];
    spoken = true;
    useStore.getState().select(undefined);
    useStore.getState().focusLayer(undefined);
    useStore.setState({ library: false });
  });

  it('asks the model once for the whole tower and never for a layer', async () => {
    tour.startTour('overview', deps(), 'en', undefined, true);
    await vi.runAllTimersAsync();
    expect(asks.length).toBe(1);
    expect(narrateCalls).toEqual([]);
  });

  it('says the intro, then one sentence per layer, in order', async () => {
    tour.startTour('overview', deps(), 'en', undefined, true);
    await vi.runAllTimersAsync();
    expect(played.map((p) => p.sentence)).toEqual([intro, ...Array.from({ length: layerCount }, (_, i) => sentenceOf(i + 1))]);
  });

  it('focuses each layer as its sentence plays, with nothing selected or hovered', async () => {
    tour.startTour('overview', deps(), 'en', undefined, true);
    await vi.runAllTimersAsync();
    for (let i = 0; i < layerCount; i++) {
      const line = played.find((p) => p.sentence === sentenceOf(i + 1));
      expect(line?.focused).toBe(i);
    }
    expect(played.every((p) => p.selected === undefined && p.hovered === undefined)).toBe(true);
  });

  it('ends with the whole tower on screen and the finish caption', async () => {
    tour.startTour('overview', deps(), 'en', undefined, true);
    await vi.runAllTimersAsync();
    expect(captions.at(-1)).toBe('Tour finished');
    expect(useStore.getState().focusedLayer).toBeUndefined();
    expect(useStore.getState().selected).toBeUndefined();
  });

  it('returns the overview caption with the tower name and its layer count', () => {
    const caption = tour.startTour('overview', deps(), 'en', undefined, true);
    expect(caption).toBe(`Overview · ${towerName} · ${layerCount} layers`);
    tour.stopTour();
  });

  it('next and previous continue the overview without the intro or a new ask', async () => {
    tour.startTour('overview', deps(), 'en', undefined, true);
    await vi.advanceTimersByTimeAsync(0);
    played = [];
    tour.tourControl('next');
    await vi.advanceTimersByTimeAsync(0);
    tour.tourControl('previous');
    await vi.advanceTimersByTimeAsync(0);
    expect(played.map((p) => p.sentence)).not.toContain(intro);
    expect(asks.length).toBe(1);
    tour.stopTour();
  });

  it('details walks the layer node by node, then the overview goes on from the next layer', async () => {
    tour.startTour('overview', deps(), 'en', undefined, true);
    while (!played.some((p) => p.sentence === sentenceOf(2))) await vi.advanceTimersByTimeAsync(100);
    played = [];
    tour.tourControl('details');
    await vi.runAllTimersAsync();
    expect(narrateCalls.length).toBeGreaterThan(0);
    expect(narrateCalls.every((c) => c.index === 1 && c.details === true)).toBe(true);
    expect(played.map((p) => p.sentence)).toContain(sentenceOf(3));
    expect(played.map((p) => p.sentence)).not.toContain(sentenceOf(2));
    tour.stopTour();
  });

  it('captions-only mode moves through the layers in order', async () => {
    spoken = false;
    tour.startTour('overview', deps(), 'en', undefined, true);
    await vi.runAllTimersAsync();
    const layerCaptions = captions.filter((c) => c.startsWith('Layer '));
    expect(layerCaptions[0]).toContain(sentenceOf(1));
    expect(layerCaptions.at(-1)).toContain(sentenceOf(layerCount));
    expect(captions.at(-1)).toBe('Tour finished');
  });

  it('stopTour in the middle leaves the layer focused and nothing moves later', async () => {
    tour.startTour('overview', deps(), 'en', undefined, true);
    await vi.advanceTimersByTimeAsync(0);
    const focusedAtStop = useStore.getState().focusedLayer;
    tour.stopTour();
    const seen = played.length;
    await vi.runAllTimersAsync();
    expect(useStore.getState().focusedLayer).toBe(focusedAtStop);
    expect(played.length).toBe(seen);
    expect(captions.at(-1)).not.toBe('Tour finished');
  });
});
