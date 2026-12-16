import { useEffect, useState } from 'react';
import ELK, { type ElkNode } from 'elkjs/lib/elk.bundled.js';
import type { EdgeKind, Protocol } from '../core/schema';
import type { ResolvedLayer, ResolvedTower } from '../core/types';
import { NODE_H, NODE_W, SCALE } from './theme';

export type XZ = [number, number];

export interface NodeBox { key: string; x: number; z: number; w: number; d: number }
export interface EdgePath { id: string; kind: EdgeKind; from: string; to: string; label?: string; protocol?: Protocol; version?: string; async?: boolean; group?: string; points: XZ[]; /** Center of the label, placed by ELK clear of the nodes. */ labelAt?: XZ }
export interface LayerLayout { index: number; width: number; depth: number; nodes: Record<string, NodeBox>; edges: EdgePath[] }
export interface TowerLayout { layers: LayerLayout[]; width: number; depth: number }

const elk = new ELK();

/** Edge label box in ELK pixels: monospace at the size the scene and the SVG draw it. */
export const LABEL = { char: 6, h: 14 };

const OPTIONS = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.layered.spacing.nodeNodeBetweenLayers': '80',
  'elk.spacing.nodeNode': '44',
  'elk.spacing.edgeNode': '22',
  'elk.spacing.edgeEdge': '14',
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
  'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER',
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
};

/** Lays out one layer left-to-right and converts it to world units centered on the origin. */
async function layoutLayer(layer: ResolvedLayer, wrap = false): Promise<LayerLayout> {
  const graph: ElkNode = {
    id: layer.id,
    layoutOptions: wrap ? { ...OPTIONS, 'elk.layered.wrapping.strategy': 'MULTI_EDGE', 'elk.aspectRatio': '1.9' } : OPTIONS,
    children: layer.nodes.map((n) => ({ id: n.key, width: NODE_W, height: NODE_H })),
    // Labels are sized for ELK, which reserves room for them: they never sit under a node.
    edges: layer.edges.map((e) => {
      const text = edgeText(e);
      return { id: e.id, sources: [e.from], targets: [e.to], labels: text ? [{ text, width: text.length * LABEL.char + 8, height: LABEL.h }] : [] };
    }),
  };
  const out = await elk.layout(graph);
  const w = (out.width ?? 0) * SCALE;
  const d = (out.height ?? 0) * SCALE;
  const toWorld = (x: number, y: number): XZ => [x * SCALE - w / 2, y * SCALE - d / 2];

  const nodes: Record<string, NodeBox> = {};
  for (const c of out.children ?? []) {
    const [x, z] = toWorld((c.x ?? 0) + NODE_W / 2, (c.y ?? 0) + NODE_H / 2);
    nodes[c.id] = { key: c.id, x, z, w: NODE_W * SCALE, d: NODE_H * SCALE };
  }

  const edges = layer.edges.map((e): EdgePath => {
    const o = out.edges?.find((x) => x.id === e.id);
    const s = o?.sections?.[0];
    const l = o?.labels?.[0];
    const points = s
      ? [s.startPoint, ...(s.bendPoints ?? []), s.endPoint].map((p) => toWorld(p.x, p.y))
      : [[nodes[e.from].x, nodes[e.from].z], [nodes[e.to].x, nodes[e.to].z]] as XZ[];
    const labelAt = l?.x !== undefined && l.y !== undefined ? toWorld(l.x + (l.width ?? 0) / 2, l.y + (l.height ?? 0) / 2) : undefined;
    return { id: e.id, kind: e.kind, from: e.from, to: e.to, label: e.label, protocol: e.protocol, version: e.version, async: e.async, group: e.group, points, labelAt };
  });

  return { index: layer.index, width: w, depth: d, nodes, edges };
}

/** The layer laid out in wrapped rows (MULTI_EDGE, aspect 1.9): for a drawing on paper, where a one-line layer prints too small. */
export const layoutWrapped = (layer: ResolvedLayer): Promise<LayerLayout> => layoutLayer(layer, true);

export async function layoutTower(tower: ResolvedTower): Promise<TowerLayout> {
  const layers = await Promise.all(tower.layers.map((l) => layoutLayer(l)));
  return {
    layers,
    width: Math.max(0, ...layers.map((l) => l.width)),
    depth: Math.max(0, ...layers.map((l) => l.depth)),
  };
}

/** Async layout as a hook; keeps the previous layout on screen while the next one computes. */
export function useLayout(tower?: ResolvedTower) {
  const [layout, setLayout] = useState<{ tower: ResolvedTower; layout: TowerLayout }>();
  useEffect(() => {
    if (!tower) return;
    let alive = true;
    layoutTower(tower).then((l) => alive && setLayout({ tower, layout: l })).catch(console.error);
    return () => { alive = false; };
  }, [tower]);
  return layout;
}

/** Point at fraction t (0..1) along a polyline, by length. */
export function pointAt(points: XZ[], t: number): XZ {
  const segs = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  let target = segs.reduce((a, b) => a + b, 0) * t;
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i] || i === segs.length - 1) {
      const k = segs[i] ? Math.min(1, target / segs[i]) : 0;
      const [a, b] = [points[i], points[i + 1]];
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    }
    target -= segs[i];
  }
  return points[0];
}

/** Text drawn on an edge: protocol (and version), label, then fire-and-forget and alternative markers. */
export function edgeText(e: { protocol?: string; version?: string; label?: string; async?: boolean; group?: string }): string {
  return [e.protocol && `${e.protocol.toUpperCase()}${e.version ? ` ${e.version}` : ''}`, e.label, e.async && 'ASYNC', e.group && `ALT ${e.group}`]
    .filter(Boolean).join(' · ');
}
