import type { ResolvedTower } from '../../core/types';
import { useStore } from '../store';
import { workspace } from './toolset';

/** What a sentence names on the tower: a node (by key) or a layer (by index). */
export type Mention = { node: string } | { layer: number };

const WORD = /[\p{L}\p{N}_]/u;
const isWord = (c: string | undefined) => !!c && WORD.test(c);

/** The positions where `name` is written in `sentence` as a whole word: not inside a longer word. */
function spots(sentence: string, name: string): number[] {
  const at: number[] = [];
  if (!name) return at;
  for (let i = sentence.indexOf(name); i >= 0; i = sentence.indexOf(name, i + 1)) {
    if (!isWord(sentence[i - 1]) && !isWord(sentence[i + name.length])) at.push(i);
  }
  return at;
}

interface Hit<T> { at: number; len: number; what: T }

/** The earliest hit; at the same position the longer name wins. */
function first<T>(hits: Hit<T>[]): Hit<T> | undefined {
  return hits.reduce<Hit<T> | undefined>((best, h) => (!best || h.at < best.at || (h.at === best.at && h.len > best.len) ? h : best), undefined);
}

/**
 * The first node label or layer title the sentence writes exactly. A label several nodes share resolves to the
 * one in the focused layer, or to none. A layer title counts only when the sentence names no node (#518).
 */
export function mentioned(sentence: string, tower: ResolvedTower, focusedLayer?: number): Mention | undefined {
  const homes = new Map<string, { key: string; layer: number }[]>();
  tower.layers.forEach((layer, i) => {
    for (const n of layer.nodes) homes.set(n.label, [...(homes.get(n.label) ?? []), { key: n.key, layer: i }]);
  });
  const nodes = [...homes].flatMap(([label, list]) => spots(sentence, label).map((at) => ({ at, len: label.length, what: list })));
  const node = first(nodes);
  if (node) {
    const list = node.what;
    const home = list.length === 1 ? list[0] : list.find((h) => h.layer === focusedLayer);
    return home && { node: home.key };
  }
  const titles = tower.layers.flatMap((l, i) => spots(sentence, l.title).map((at) => ({ at, len: l.title.length, what: i })));
  const layer = first(titles);
  return layer && { layer: layer.what };
}

/**
 * Moves the screen to what the agent names while it speaks (#518): a node is selected and its layer focused, a
 * layer is focused with the selection cleared. Only after a tool that read the layers, and never after select_node,
 * which already chose.
 */
export function followSentence(sentence: string, tools: string[]) {
  if (workspace() !== 'tower') return;
  if (!tools.some((t) => t === 'list_layers' || t === 'layer_nodes') || tools.includes('select_node')) return;
  const s = useStore.getState();
  const tower = s.workspace?.towers[s.stack.at(-1) ?? ''] as ResolvedTower | undefined;
  if (!tower) return;
  const hit = mentioned(sentence, tower, s.focusedLayer);
  if (!hit) return;
  if ('node' in hit) {
    s.focusLayer(tower.layers.findIndex((l) => l.nodes.some((n) => n.key === hit.node)));
    s.select(hit.node);
  } else {
    s.focusLayer(hit.layer);
    s.select(undefined);
  }
}
