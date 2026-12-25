import type { ResolvedTower } from '../../core/types';
import { useStore } from '../store';
import { type Narration, narrateLayer, parts } from './narrate';
import type { VoiceAction } from './commands';
import { TAIL_MS } from './duplex';
import type { TowerNarration, narrateTower } from './narrate-tower';
import { pause, readTime, until } from './tour-time';

/**
 * The guided tour driver (#275): the tower on screen is walked layer by layer. Each layer is focused, its
 * intro is said, then one sentence per node while that node is lit, then the next layer. The outside
 * effects (speech, the mic, the narration model) come in through TourDeps, so this file imports nothing
 * from voice.ts: voice.ts → actions.ts → tour.ts would otherwise be an import cycle.
 */
export interface TourDeps {
  narrate: typeof narrateLayer;
  say(sentence: string, onPlay?: () => void): void;
  drained(): Promise<void>;
  /** Resets the echo filter's text; nothing is playing when it is called. */
  newReply(): void;
  stopSpeaking(): void;
  /** Settings > Voice > Spoken replies. */
  spoken(): boolean;
  /** Talking over a reply stops it at once (Settings > Voice > Interrupt by voice), so no pause between sentences is needed. */
  interruptible?: () => boolean;
  /** The voice caption's "did" line. */
  caption(text: string): void;
  /** Re-arms the 2-minute idle stop of the mic, so a long tour does not turn it off. */
  keepAlive(): void;
  /** The user is speaking or a clip is being transcribed. */
  busy(): boolean;
  narrateTower: typeof narrateTower;
}
export type TourOp = 'next' | 'previous' | 'details' | 'stop';

interface Tour {
  tower: ResolvedTower;
  said: string;
  /** The language the tour was started in; the narration is asked in it. */
  lang: 'it' | 'en';
  deps: TourDeps;
  /** One controller per loop: a control jump aborts the loop and starts a new one. */
  ctl: AbortController;
  /**
   * Lives as long as the tour. A control jump must not cancel a summary: the next visit to that layer reuses
   * it. Only stopTour() and the end of the tour abort it.
   */
  life: AbortController;
  /** Ends the tour when the user leaves its tower or opens the library. */
  unsub?: () => void;
  /** The layer being walked now, as the controls see it. */
  at: number;
  /** A tour of one layer, started with a layer: next and previous walk only the neighbouring layer. */
  oneLayer: boolean;
  /**
   * Set when a layer's speech played nothing (synthesis failed, or autoplay is blocked). Speech is not working
   * then, so the rest of the tour is captions only instead of waiting on drained() for every layer.
   */
  silent: boolean;
  /**
   * The summary narration of each layer, kept for the tour's life: going back to a layer, or a details
   * retelling that moves on to the next one, must not ask the model again. Details parts are not cached.
   */
  narrations: Map<number, Promise<Narration & { cost?: number; fallback?: boolean }>>;
  /** The overview: the whole tower's narration, asked once for the tour's life. */
  towerNarration?: Promise<TowerNarration>;
  /** The tour walks the whole tower with one intro and a sentence per layer, not node by node. */
  overview: boolean;
}

let tour: Tour | undefined;

/** The tower on screen: the top of the stack. Undefined in the library with nothing behind it. */
const onScreen = (): ResolvedTower | undefined => {
  const s = useStore.getState();
  if (!s.workspace || !s.stack.length) return undefined;
  return s.workspace.towers[s.stack[s.stack.length - 1]] as ResolvedTower | undefined;
};

/**
 * The summary narration of a layer, asked once and then reused. A failed ask is dropped from the cache so a
 * later visit asks again; an abort is kept, since the tour is over then. The catch also keeps a summary nobody
 * awaits (a stopped tour) from becoming an unhandled rejection.
 */
function summary(t: Tour, index: number) {
  const cached = t.narrations.get(index);
  if (cached) return cached;
  const p = Promise.resolve(t.deps.narrate(t.tower, index, { said: t.said, language: t.lang }, t.life.signal));
  t.narrations.set(index, p);
  p.catch((err) => {
    if (t.narrations.get(index) === p && (err as Error).name !== 'AbortError') t.narrations.delete(index);
  });
  return p;
}

/**
 * The captions-only way of one layer: the same sentences one at a time, each for its reading time. Used when
 * speech is off, and when speech failed to play this layer.
 */
async function captionLayer(t: Tour, at: string, nar: Narration, signal: AbortSignal, withIntro: boolean) {
  const { deps } = t;
  if (withIntro && nar.intro) {
    deps.keepAlive();
    useStore.getState().hover(undefined);
    useStore.getState().select(undefined);
    deps.caption(`${at} · ${nar.intro}`);
    await pause(readTime(nar.intro), signal);
  }
  for (const line of nar.lines) {
    deps.keepAlive();
    useStore.getState().hover(line.key);
    useStore.getState().select(line.key);
    deps.caption(`${at} · ${line.sentence}`);
    await pause(readTime(line.sentence), signal);
  }
  if (nar.rest) {
    deps.keepAlive();
    useStore.getState().hover(undefined);
    useStore.getState().select(undefined);
    deps.caption(`${at} · ${nar.rest}`);
    await pause(readTime(nar.rest), signal);
  }
}

/**
 * Says one layer's narration (or one part of a details retelling). Spoken: the sentences are queued and
 * the loop waits for the queue to drain, each line lighting its node as it plays. Captions only: the same
 * sentences one at a time, each for its reading time. Then a short pause, the moment the mic can hear a
 * command again (half-duplex ignores it while a reply plays).
 */
async function speakLayer(t: Tour, at: string, nar: Narration, signal: AbortSignal, withIntro: boolean) {
  const { deps } = t;
  // The 2-minute idle stop counts from the last keepAlive(), and a long retelling of one layer can outlast it:
  // so it is re-armed before every sentence, not once per layer.
  if (deps.spoken() && !t.silent) {
    let sent = 0;
    let played = 0;
    const onPlay = () => { played++; };
    if (withIntro && nar.intro) {
      deps.keepAlive();
      deps.say(nar.intro, () => useStore.getState().select(undefined));
    }
    for (const line of nar.lines) {
      deps.keepAlive();
      sent++;
      deps.say(line.sentence, () => {
        onPlay();
        useStore.getState().hover(line.key);
        useStore.getState().select(line.key);
        deps.caption(`${at} · ${line.sentence}`);
      });
    }
    // The rest groups the nodes without a line: nothing of them is lit, so the hover is cleared as it plays.
    if (nar.rest) {
      deps.keepAlive();
      sent++;
      deps.say(nar.rest, () => {
        onPlay();
        useStore.getState().hover(undefined);
        useStore.getState().select(undefined);
      });
    }
    await until(deps.drained(), signal);
    // Autoplay blocked or every synthesis failed: nothing played, so no line was lit or captioned. The layer is
    // then shown in captions, and speech is not tried again for the rest of the tour, since it is not working.
    if (sent > 0 && played === 0) {
      t.silent = true;
      await captionLayer(t, at, nar, signal, withIntro);
    }
  } else {
    await captionLayer(t, at, nar, signal, withIntro);
  }
  useStore.getState().hover(undefined);
  // The reply's tail (TAIL_MS) is dropped by keepClip, so the pause is that much longer: the user gets the full 1.5 s.
  await settle(deps, TAIL_MS + 1500, signal);
}

/** The pause after a sentence, then the user's turn: the mic is only useful again once they stop, but never wait for ever. */
async function settle(deps: TourDeps, ms: number, signal: AbortSignal) {
  await pause(ms, signal);
  if (deps.busy()) {
    let waited = 0;
    while (deps.busy() && waited < 8000) { await pause(250, signal); waited += 250; }
  }
}

/** The overview's view of one layer: focused, nothing selected or hovered, captioned with its sentence. */
function showLayer(t: Tour, i: number, sentence: string) {
  t.at = i;
  const s = useStore.getState();
  s.focusLayer(i);
  s.select(undefined);
  s.hover(undefined);
  t.deps.caption(`Layer ${i + 1} of ${t.tower.layers.length} · ${sentence}`);
}

/** The captions-only overview of one layer: the intro if asked, then the sentence, each for its reading time. */
async function captionOverview(t: Tour, i: number, nar: TowerNarration, signal: AbortSignal, withIntro: boolean) {
  if (withIntro) {
    t.deps.caption(nar.intro);
    await pause(readTime(nar.intro), signal);
  }
  showLayer(t, i, nar.layers[i]);
  await pause(readTime(nar.layers[i]), signal);
}

/**
 * Says one layer of the overview: the intro (first layer only) and its sentence queued together, each layer
 * focused as its sentence plays. The same silent rule as speakLayer; then the pause before the next layer.
 */
async function speakOverview(t: Tour, i: number, nar: TowerNarration, signal: AbortSignal, withIntro: boolean) {
  const { deps } = t;
  deps.keepAlive();
  if (deps.spoken() && !t.silent) {
    let played = false;
    if (withIntro) deps.say(nar.intro, () => { played = true; deps.caption(nar.intro); });
    deps.say(nar.layers[i], () => { played = true; showLayer(t, i, nar.layers[i]); });
    await until(deps.drained(), signal);
    if (!played) {
      t.silent = true;
      await captionOverview(t, i, nar, signal, withIntro);
    }
  } else {
    await captionOverview(t, i, nar, signal, withIntro);
  }
  await settle(deps, TAIL_MS + 800, signal);
}

/**
 * Says the overview from layer `from` to the last in one queue: the intro and every sentence, each layer
 * focused as its sentence plays. Only when talking over a reply stops it, so no pause is needed between them.
 */
async function speakFlowing(t: Tour, from: number, nar: TowerNarration, signal: AbortSignal, withIntro: boolean) {
  const { deps } = t;
  let played = false;
  let sent = 0;
  if (withIntro) {
    sent++;
    deps.say(nar.intro, () => { played = true; deps.keepAlive(); deps.caption(nar.intro); });
  }
  for (let i = from; i < nar.layers.length; i++) {
    sent++;
    deps.say(nar.layers[i], () => {
      played = true;
      deps.keepAlive();
      showLayer(t, i, nar.layers[i]);
    });
  }
  await until(deps.drained(), signal);
  if (sent > 0 && !played) {
    t.silent = true;
    for (let i = from; i < nar.layers.length; i++) await captionOverview(t, i, nar, signal, withIntro && i === from);
  }
}

/**
 * The overview (#518): the intro, then one sentence per layer. A details request walks that layer node by
 * node first, and the overview goes on from the next layer.
 */
async function walkOverview(t: Tour, from: number, details: boolean, intro: boolean, signal: AbortSignal) {
  const { tower, deps } = t;
  t.towerNarration ??= deps.narrateTower(tower, { said: t.said, language: t.lang }, t.life.signal);
  const nar = await until(t.towerNarration, signal);
  let i = from;
  if (details) {
    await walk(t, i, true, signal, i + 1);
    i++;
  }
  if (deps.spoken() && !t.silent && deps.interruptible?.()) {
    await speakFlowing(t, i, nar, signal, intro && i === from);
  } else {
    for (; i < tower.layers.length; i++) await speakOverview(t, i, nar, signal, intro && i === from);
  }
}

/**
 * Walks the tower from `from`. In details mode the first layer is retold part by part; every other layer
 * is narrated once, with the next one asked for in the background. Resolves when the last layer is done.
 */
async function walk(t: Tour, from: number, details: boolean, signal: AbortSignal, end = t.oneLayer ? from + 1 : t.tower.layers.length) {
  const { tower, deps } = t;
  const n = tower.layers.length;
  for (let i = from; i < end; i++) {
    t.at = i;
    deps.keepAlive();
    useStore.getState().focusLayer(i);
    useStore.getState().select(undefined);
    const at = `Layer ${i + 1} of ${n}`;
    deps.caption(`${at} · ${tower.layers[i].title}`);
    // The current layer is asked before the next one, so the model answers this layer first. The wait races
    // the loop signal: the summary itself lives as long as the tour, so a jump does not cancel it.
    const current = details && i === from ? undefined : summary(t, i);
    if (i + 1 < end) summary(t, i + 1);
    // newReply() once, before the layer's first sentence: the echo filter compares with this reply only.
    deps.newReply();
    if (current) {
      await speakLayer(t, at, await until(current, signal), signal, true);
    } else {
      for (let part = 0; part < parts(tower, i); part++) {
        const nar = await deps.narrate(tower, i, { said: t.said, language: t.lang, details: true, part }, signal);
        await speakLayer(t, at, nar, signal, part === 0);
      }
    }
  }
}

/**
 * Ends the tour's bookkeeping: it is no longer the running tour, the store listener is dropped, and the
 * summaries still being asked are cancelled. Shared by a normal end, a failure and stopTour().
 */
function release(t: Tour) {
  if (tour === t) tour = undefined;
  t.unsub?.();
  t.unsub = undefined;
  t.life.abort();
}

/** One loop: walks the tower, and ends the tour when it finishes or fails. A stopped loop ends silently. */
async function run(t: Tour, from: number, details: boolean, intro: boolean) {
  const signal = t.ctl.signal;
  try {
    if (t.overview) await walkOverview(t, from, details, intro, signal);
    else await walk(t, from, details, signal);
    if (signal.aborted) return;
    useStore.getState().hover(undefined);
    if (t.overview) useStore.getState().resetView();
    useStore.getState().select(undefined);
    t.deps.caption('Tour finished');
    release(t);
  } catch (err) {
    if (signal.aborted || (err as Error).name === 'AbortError') return;
    release(t);
    useStore.getState().hover(undefined);
    t.deps.caption(`Tour stopped: ${(err as Error).message}`);
  }
}

/**
 * A control jump: the current loop is cancelled, its speech stopped, and a new loop starts at `from`. The
 * summaries stay cached, so a layer already told is not asked again. The hover is cleared here because the
 * node lit by the old loop would otherwise stay lit until the new layer's first line.
 */
function restart(t: Tour, from: number, details: boolean, intro = false) {
  t.ctl.abort();
  t.deps.stopSpeaking();
  useStore.getState().hover(undefined);
  t.ctl = new AbortController();
  void run(t, from, details, intro);
}

const nodeLayer = (tower: ResolvedTower, key: string | undefined) =>
  tower.layers.findIndex((l) => l.nodes.some((n) => n.key === key));

function layerIndex(tower: ResolvedTower, layer: number | 'here'): number | undefined {
  const s = useStore.getState();
  const i = layer === 'here' ? s.focusedLayer ?? nodeLayer(tower, s.selected) : layer;
  return i !== undefined && i >= 0 && i < tower.layers.length ? i : undefined;
}

const nodeByNodeCaption = (t: Tour, i: number) =>
  `Layer ${i + 1} of ${t.tower.layers.length} · ${t.tower.layers[i].title} · node by node`;

/**
 * Starts the tour of the tower on screen; the loop runs in the background, the caption is returned. With a
 * layer, only that layer is walked, node by node. Undefined when the layer names nothing on screen.
 */
export function startTour(said: string, deps: TourDeps, lang: 'it' | 'en' = 'en', layer?: number | 'here', overview?: true): string | undefined {
  const tower = onScreen();
  if (!tower) return 'No tower on screen';
  const from = layer === undefined ? 0 : layerIndex(tower, layer);
  if (from === undefined) return undefined;
  stopTour();
  const s = useStore.getState();
  if (s.library) s.showLibrary(false);
  s.select(undefined);
  if (overview) s.resetView();
  const t: Tour = { tower, said, lang, deps, ctl: new AbortController(), life: new AbortController(), at: from, oneLayer: layer !== undefined, silent: false, narrations: new Map(), overview: !!overview };
  tour = t;
  // Subscribed after the library and selection changes above, which are the tour's own. Any later change of
  // the stack (another project, a sub-tower, going up) or opening the library means the tour's layer numbers
  // no longer match the screen. A live reload rebuilds the stack array even when nothing moved, so the ids are
  // compared; and share() keeps an unchanged tower as the same object, so a different object on screen means
  // the toured tower was really edited.
  t.unsub = useStore.subscribe((s, prev) => {
    if (tour !== t) return;
    const sameIds = s.stack.length === prev.stack.length && s.stack.every((id, i) => id === prev.stack[i]);
    const opened = s.library && !prev.library;
    if (sameIds && !opened && onScreen() === t.tower) return;
    stopTour();
    deps.caption('Tour stopped');
  });
  void run(t, from, t.oneLayer, !!overview);
  if (overview) return `Overview · ${tower.name} · ${tower.layers.length} layers`;
  return t.oneLayer ? nodeByNodeCaption(t, from) : `Guided tour · ${tower.name} · ${tower.layers.length} layers`;
}

/** The voice controls: next and previous jump, details retells the layer, stop ends the tour. */
export function tourControl(op: TourOp): string {
  const t = tour;
  if (!t) return 'No tour running';
  const i = t.at;
  const last = t.tower.layers.length - 1;
  switch (op) {
    case 'next':
      if (i >= last) { stopTour(); t.deps.caption('Tour finished'); return 'Tour finished'; }
      restart(t, i + 1, t.oneLayer);
      return t.oneLayer ? nodeByNodeCaption(t, i + 1) : 'Next layer';
    case 'previous':
      restart(t, Math.max(0, i - 1), t.oneLayer);
      return t.oneLayer ? nodeByNodeCaption(t, Math.max(0, i - 1)) : 'Previous layer';
    case 'details':
      restart(t, i, true);
      return `Layer ${i + 1} in detail`;
    case 'stop':
      stopTour();
      t.deps.caption('Tour stopped');
      return 'Tour stopped';
  }
}

export const isTouring = () => tour !== undefined;

/**
 * The actions that mean the tour while it runs: next / previous, back, details, stop. Start and the
 * layer / node / overview commands are not tour controls: they end the tour, or go to the parser as usual.
 * One place decides it, so the route in voice.ts and the mid-sentence interrupt never disagree.
 */
export function isTourCommand(a: VoiceAction): boolean {
  if (a.kind === 'step' || a.kind === 'back') return true;
  return a.kind === 'tour' && (a.op === 'details' || a.op === 'stop');
}

/** Ends the tour quietly: mic off, Esc, or another command. Speech stops and the highlight clears. */
export function stopTour() {
  const t = tour;
  if (!t) return;
  release(t);
  t.ctl.abort();
  t.deps.stopSpeaking();
  useStore.getState().hover(undefined);
}
