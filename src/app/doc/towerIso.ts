import type { ResolvedTower } from '../../core/types';
import { esc, fit, MONO, UI } from '../exportSvg';
import type { NodeBox, TowerLayout } from '../layout';
import { CAMERA_START, COLORS, LAYER_GAP, LIVE, PLATE_PAD } from '../theme';

type V3 = [number, number, number];

const CHAR = 0.42;
const NODE_H = 0.35;
const AZ = Math.atan2(CAMERA_START[0], CAMERA_START[2]);
const EL = Math.atan2(CAMERA_START[1], Math.hypot(CAMERA_START[0], CAMERA_START[2]));
const R = [Math.cos(AZ), 0, -Math.sin(AZ)];
const U = [-Math.sin(AZ) * Math.sin(EL), Math.cos(EL), -Math.cos(AZ) * Math.sin(EL)];

const project = ([x, y, z]: V3): [number, number] => [x * R[0] + z * R[2], -(x * U[0] + y * U[1] + z * U[2])];
const screen = (p: V3) => project(p).map((v) => v.toFixed(2)).join(',');

function isoNode(box: NodeBox, y: number, label: string): string {
  const x0 = box.x - box.w / 2;
  const x1 = box.x + box.w / 2;
  const z0 = box.z - box.d / 2;
  const z1 = box.z + box.d / 2;
  const top = y + NODE_H;
  const face = (pts: V3[], attrs: string) => `<polygon points="${pts.map((p) => screen(p)).join(' ')}" ${attrs}/>`;
  const [lx, ly] = project([box.x, top, box.z]);
  return [
    '<g class="iso-node">',
    face([[x0, y, z1], [x1, y, z1], [x1, top, z1], [x0, top, z1]], `fill="${COLORS.orange}" fill-opacity="0.85"`),
    face([[x1, y, z0], [x1, y, z1], [x1, top, z1], [x1, top, z0]], `fill="${COLORS.orange}" fill-opacity="0.85"`),
    face([[x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1]], `fill="#13305c" stroke="${COLORS.orange}" stroke-width="0.05"`),
    `<text x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" font-family="${UI}" font-size="${CHAR}" font-weight="700" fill="${COLORS.white}" text-anchor="middle">${esc(fit(label, 18 * CHAR, CHAR))}</text>`,
    '</g>',
  ].join('');
}

/** A 3D view of the tower as a vector drawing: the start camera's orthographic projection of the same layout as the scene. */
export function towerIso(tower: ResolvedTower, layout: TowerLayout): string {
  const n = tower.layers.length;
  const W = layout.width / 2 + PLATE_PAD;
  const D = layout.depth / 2 + PLATE_PAD;
  const yOf = (i: number) => ((n - 1) * LAYER_GAP) / 2 - i * LAYER_GAP;
  const corners: [number, number][] = [[-W, -D], [W, -D], [W, D], [-W, D]];

  const at = new Map<string, { layer: number; box: NodeBox }>();
  for (const ll of layout.layers) for (const box of Object.values(ll.nodes)) at.set(box.key, { layer: ll.index, box });
  const links = tower.links.flatMap((l) => {
    const a = at.get(l.from);
    const b = at.get(l.to);
    return a && b && a.layer !== b.layer ? [{ a, b, lower: Math.max(a.layer, b.layer) }] : [];
  });

  const frames = tower.layers.map((layer, i) => {
    const y = yOf(i);
    const code = `L${String(i + 1).padStart(2, '0')}`;
    const title = fit(layer.title, 28 * CHAR, CHAR);
    const [cx, cy] = project([-W, y, D]);
    return { layer, i, y, texts: [{ text: code, x: cx - 0.6, y: cy }, { text: title, x: cx - 0.6, y: cy + 0.9 }] };
  });

  const pts: [number, number][] = [];
  for (const f of frames) {
    for (const [x, z] of corners) pts.push(project([x, f.y, z]));
    for (const t of f.texts) pts.push([t.x - t.text.length * CHAR, t.y - 0.75], [t.x, t.y]);
  }
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs) - 1.5;
  const minY = Math.min(...ys) - 1.5;
  const vw = Math.max(...xs) - Math.min(...xs) + 3;
  const vh = Math.max(...ys) - Math.min(...ys) + 3;

  const body = [...frames].reverse().flatMap(({ layer, i, y, texts }) => {
    const ll = layout.layers[i];
    const plate = `<polygon points="${corners.map(([x, z]) => screen([x, y, z])).join(' ')}" fill="#0f2a52" fill-opacity="0.72" stroke="${LIVE.run}" stroke-width="0.06"/>`;
    const labels = texts.map((t, k) => `<text x="${t.x.toFixed(2)}" y="${t.y.toFixed(2)}" font-family="${k ? UI : MONO}" font-size="0.75"${k ? ' font-weight="600"' : ''} fill="${k ? COLORS.dim : COLORS.orange}" text-anchor="end">${esc(t.text)}</text>`);
    const edges = ll.edges.map((e) => `<polyline points="${e.points.map(([x, z]) => screen([x, y, z])).join(' ')}" fill="none" stroke="${COLORS.orange}" stroke-opacity="0.8" stroke-width="0.07"/>`);
    const nodes = layer.nodes.flatMap((n) => {
      const box = ll.nodes[n.key];
      return box ? [isoNode(box, y, n.label)] : [];
    });
    const linkPaths = links.filter((k) => k.lower === i).map(({ a, b }) => {
      const ya = yOf(a.layer);
      const yb = yOf(b.layer);
      const lift = Math.abs(ya - yb) / 2;
      const d = `M${screen([a.box.x, ya, a.box.z])} C${screen([a.box.x, ya + lift, a.box.z])} ${screen([b.box.x, yb + lift, b.box.z])} ${screen([b.box.x, yb, b.box.z])}`;
      return `<path class="iso-link" d="${d}" fill="none" stroke="${LIVE.run}" stroke-opacity="0.7" stroke-width="0.06"/>`;
    });
    return [`<g class="iso-layer" data-layer="${esc(layer.id)}">`, plate, ...labels, ...edges, ...nodes, ...linkPaths, '</g>'];
  });

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX.toFixed(2)} ${minY.toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}" preserveAspectRatio="xMidYMid meet" role="img">`,
    `<title>${esc(`${tower.name} — 3D view`)}</title>`,
    `<rect x="${minX.toFixed(2)}" y="${minY.toFixed(2)}" width="${vw.toFixed(2)}" height="${vh.toFixed(2)}" fill="${COLORS.plate}"/>`,
    ...body,
    '</svg>',
  ].join('\n');
}
