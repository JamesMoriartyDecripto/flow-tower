import type { TowerDoc } from '../../core/doc';
import type { Workspace } from '../../core/types';
import type { Palette } from '../exportSvg';
import { slug, towerSvg } from '../exportSvg';
import type { TowerLayout } from '../layout';
import { towerIso } from './towerIso';

/**
 * A light palette for paper: the app's dark theme would print as a dark block on every page. Same
 * roles as the app's palette, so the drawing reads the same.
 */
export const PAPER: Palette = {
  bg: '#ffffff', plate: '#f4f6fa', accent: '#c2410c', accent2: '#b45309', text: '#111827', dim: '#4b5563',
};

export interface DocImages {
  /** Keyed by tower id: the whole-tower map of a cover. */
  covers: Record<string, string>;
  /** Keyed by tower id: the 3D view of a chapter. */
  towers: Record<string, string>;
  /** Keyed by layer id (the layer's document anchor is derived from it). */
  layers: Record<string, string>;
}

/** The SVG drawings of the document: the cover map, the 3D view of each tower and one drawing per layer. */
export function docImages(ws: Workspace, doc: TowerDoc, layouts: Record<string, TowerLayout>): DocImages {
  const out: DocImages = { covers: {}, towers: {}, layers: {} };
  const root = ws.towers[doc.towerId];
  const rootLayout = layouts[doc.towerId];
  if (root && rootLayout) out.covers[doc.towerId] = towerSvg(root, rootLayout, { arrange: 'map', palette: PAPER, fluid: true, idPrefix: `cover-${slug(doc.towerId)}-` });
  for (const c of doc.chapters) {
    const tower = ws.towers[c.towerId];
    const layout = layouts[c.towerId];
    if (!tower || !layout) continue;
    out.towers[c.towerId] = towerIso(tower, layout);
    // Bare: the layer heading above the drawing already carries its title, so the drawing does not repeat it.
    for (const l of c.layers) out.layers[l.id] = towerSvg(tower, layout, { layers: [l.index], palette: PAPER, bare: true, fluid: true, idPrefix: `${slug(l.id)}-` });
  }
  return out;
}
