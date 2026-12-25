import { useStore } from '../store';
import { TAIL_MS } from './duplex';
import type { TowerNarration } from './narrate-tower';
import type { Tour } from './tour';
import { pause, readTime, settle, until } from './tour-time';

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
export async function speakOverview(t: Tour, i: number, nar: TowerNarration, signal: AbortSignal, withIntro: boolean) {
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
export async function speakFlowing(t: Tour, from: number, nar: TowerNarration, signal: AbortSignal, withIntro: boolean) {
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
