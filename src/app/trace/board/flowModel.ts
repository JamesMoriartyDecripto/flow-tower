import { sankey, type SankeyGraph } from 'd3-sankey';

export interface FlowItem<T> {
  path: string[];
  value: number;
  color: string;
  strong: boolean;
  sources: T[];
}

export interface FlowNode<T> {
  id: string;
  stage: number;
  name: string;
  items: FlowItem<T>[];
  value?: number;
}

export interface FlowLink<T> {
  source: string;
  target: string;
  value: number;
  item: FlowItem<T>;
}

/** Keeps the `max - 1` largest names of `stage` and renames the rest `other`, then merges items that now share path, colour and strength. */
export function foldStage<T>(items: FlowItem<T>[], stage: number, max: number, other: string): FlowItem<T>[] {
  const sums = new Map<string, number>();
  for (const it of items) sums.set(it.path[stage], (sums.get(it.path[stage]) ?? 0) + it.value);
  const ranked = [...sums].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  const kept = ranked.length > max ? new Set(ranked.slice(0, max - 1)) : null;
  const merged = new Map<string, FlowItem<T>>();
  for (const it of items) {
    const path = kept && !kept.has(it.path[stage]) ? it.path.map((name, i) => (i === stage ? other : name)) : it.path;
    const key = JSON.stringify([path, it.color, it.strong]);
    const prev = merged.get(key);
    merged.set(
      key,
      prev ? { ...prev, value: prev.value + it.value, sources: [...prev.sources, ...it.sources] } : { ...it, path },
    );
  }
  return [...merged.values()];
}

/** The Sankey graph of `items`: nodes in the order of `orders`, one link per item between each two stages. */
export function layoutFlow<T>(
  items: FlowItem<T>[],
  orders: string[][],
  box: { width: number; height: number; left: number; right: number },
): SankeyGraph<FlowNode<T>, FlowLink<T>> {
  if (items.length === 0) return { nodes: [], links: [] };
  const nodes = orders.flatMap((names, stage) =>
    names.flatMap((name): FlowNode<T>[] => {
      const at = items.filter((it) => it.path[stage] === name);
      return at.length ? [{ id: `${stage} ${name}`, stage, name, items: at }] : [];
    }),
  );
  const links: FlowLink<T>[] = items.flatMap((item) =>
    item.path.slice(1).map((name, i) => ({
      source: `${i} ${item.path[i]}`,
      target: `${i + 1} ${name}`,
      value: item.value,
      item,
    })),
  );
  const last = items[0].path.length - 1;
  const stageOrder = [0, last, ...Array.from({ length: Math.max(0, last - 1) }, (_, i) => i + 1)];
  const rank = (stage: number, name: string) => orders[stage].indexOf(name);
  const compare = (a: FlowItem<T>, b: FlowItem<T>) => {
    for (const stage of stageOrder) {
      const d = rank(stage, a.path[stage]) - rank(stage, b.path[stage]);
      if (d !== 0) return d;
    }
    return 0;
  };
  return sankey<FlowNode<T>, FlowLink<T>>()
    .nodeId((n) => n.id)
    .nodeWidth(12)
    .nodePadding(18)
    .nodeSort(null)
    .linkSort((a, b) => compare(a.item, b.item))
    .extent([
      [box.left, 10],
      [box.width - box.right, box.height - 10],
    ])({ nodes, links });
}
