import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadLibrary } from '../src/core/loader';
import type { Narration } from '../src/app/voice/narrate';

/** The tour's node selection (#518) on the real dev-squad tower: fake speech, fake narration, fake timers. */
describe('guided tour selects the node it explains (#518)', () => {
  let useStore: typeof import('../src/app/store').useStore;
  let tour: typeof import('../src/app/voice/tour');
  let towerKeys: string[][];
  let titles: string[];
  let calls: { index: number; part?: number; details?: boolean }[];
  let captions: string[];
  let selections: (string | undefined)[];
  /** The selection seen by each sentence once it starts to play, in order. */
  let selectedWhenPlayed: { sentence: string; selected?: string }[];
  let spoken: boolean;

  /** A fixed narration: an intro, and one line per node of the layer. */
  const narration = (index: number): Narration => ({
    intro: `Intro ${index}.`,
    lines: towerKeys[index].map((k) => ({ key: k, sentence: `Line for ${k} in layer ${index}.` })),
  });

  const deps = () => ({
    narrate: (async (_tower: unknown, index: number, opts: { details?: boolean; part?: number }) => {
      calls.push({ index, part: opts.part, details: opts.details });
      return narration(index);
    }) as unknown as typeof import('../src/app/voice/narrate').narrateLayer,
    say: (sentence: string, onPlay?: () => void) => {
      onPlay?.();
      selectedWhenPlayed.push({ sentence, selected: useStore.getState().selected });
    },
    drained: async () => undefined,
    newReply: () => undefined,
    stopSpeaking: () => undefined,
    spoken: () => spoken,
    caption: (text: string) => { captions.push(text); },
    keepAlive: () => undefined,
    busy: () => false,
    narrateTower: async () => ({ intro: '', layers: [], cost: 0, fallback: false }),
  });

  beforeAll(async () => {
    vi.stubGlobal('location', { search: '' });
    ({ useStore } = await import('../src/app/store'));
    tour = await import('../src/app/voice/tour');
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    useStore.getState().setWorkspace(workspace);
    useStore.getState().openProject(workspace.projects[0]);
    const t = useStore.getState().workspace!.towers[workspace.projects[0]];
    towerKeys = t.layers.map((l) => l.nodes.map((n) => n.key));
    titles = t.layers.map((l) => l.title);
    // Records each selection change, so a test can check which node was selected when.
    useStore.subscribe((s, prev) => { if (s.selected !== prev.selected) selections.push(s.selected); });
  });

  beforeEach(() => {
    vi.useFakeTimers();
    calls = [];
    captions = [];
    selections = [];
    selectedWhenPlayed = [];
    spoken = true;
    useStore.getState().select(undefined);
    useStore.getState().focusLayer(undefined);
    useStore.setState({ library: false });
  });

  it('selects each line\'s node in order as its sentence plays', async () => {
    tour.startTour('tour', deps());
    await vi.runAllTimersAsync();
    expect(selections.filter((k) => k !== undefined).slice(0, 3)).toEqual(towerKeys[0].slice(0, 3));
    const line = selectedWhenPlayed.find((p) => p.sentence === `Line for ${towerKeys[0][1]} in layer 0.`);
    expect(line?.selected).toBe(towerKeys[0][1]);
  });

  it('selects nothing while an intro plays, and nothing after the tour finishes', async () => {
    tour.startTour('tour', deps());
    await vi.runAllTimersAsync();
    expect(selectedWhenPlayed.find((p) => p.sentence === 'Intro 1.')?.selected).toBeUndefined();
    expect(captions.at(-1)).toBe('Tour finished');
    expect(useStore.getState().selected).toBeUndefined();
  });

  it('stopTour keeps the node the tour was explaining selected', async () => {
    tour.startTour('tour', deps());
    await vi.advanceTimersByTimeAsync(0);
    const last = towerKeys[0].at(-1);
    expect(useStore.getState().selected).toBe(last);
    tour.stopTour();
    expect(useStore.getState().selected).toBe(last);
  });

  it('a tour of layer 2 walks only that layer, node by node, with details', async () => {
    const caption = tour.startTour('tour', deps(), 'en', 2);
    expect(caption).toBe(`Layer 3 of ${towerKeys.length} · ${titles[2]} · node by node`);
    await vi.runAllTimersAsync();
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every((c) => c.index === 2 && c.details === true)).toBe(true);
    expect(captions.at(-1)).toBe('Tour finished');
  });

  it('a layer that does not exist starts no tour', () => {
    expect(tour.startTour('tour', deps(), 'en', towerKeys.length)).toBeUndefined();
    expect(tour.isTouring()).toBe(false);
  });

  it('"here" walks the focused layer, else the layer of the selected node, else nothing', async () => {
    useStore.getState().focusLayer(1);
    expect(tour.startTour('tour', deps(), 'en', 'here')).toBe(`Layer 2 of ${towerKeys.length} · ${titles[1]} · node by node`);
    tour.stopTour();

    useStore.getState().focusLayer(undefined);
    useStore.getState().select(towerKeys[3][0]);
    expect(tour.startTour('tour', deps(), 'en', 'here')).toContain(`Layer 4 of`);
    tour.stopTour();

    useStore.getState().focusLayer(undefined);
    useStore.getState().select(undefined);
    expect(tour.startTour('tour', deps(), 'en', 'here')).toBeUndefined();
    expect(tour.isTouring()).toBe(false);
  });

  it('next in a one-layer tour tells the next layer only', async () => {
    tour.startTour('tour', deps(), 'en', 2);
    await vi.advanceTimersByTimeAsync(0);
    expect(tour.tourControl('next')).toBe(`Layer 4 of ${towerKeys.length} · ${titles[3]} · node by node`);
    await vi.advanceTimersByTimeAsync(0);
    expect(useStore.getState().focusedLayer).toBe(3);
    tour.stopTour();
    expect(calls.filter((c) => c.index !== 2 && c.index !== 3)).toEqual([]);
    expect(calls.filter((c) => c.index === 3).every((c) => c.details === true)).toBe(true);
  });

  it('captions-only mode selects each node as its line is captioned', async () => {
    spoken = false;
    tour.startTour('tour', deps());
    await vi.advanceTimersByTimeAsync(2001);
    expect(useStore.getState().selected).toBe(towerKeys[0][0]);
    tour.stopTour();
  });
});
