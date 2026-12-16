import { describe, expect, it } from 'vitest';
import { towerIso } from '../src/app/doc/towerIso';
import { layoutTower } from '../src/app/layout';
import { buildTower, loadLibrary } from '../src/core/loader';
import { TowerSchema } from '../src/core/schema';

const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

describe('3D view as a vector drawing', () => {
  it('draws every layer, node and cross-layer link of a tower, and is the same on every call', async () => {
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    const tower = workspace.towers[workspace.projects[0]];
    const layout = await layoutTower(tower);
    const svg = towerIso(tower, layout);

    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    const root = svg.slice(0, svg.indexOf('>') + 1);
    expect(root).not.toMatch(/ (width|height)=/);
    const [x, y, w, h] = /viewBox="([^"]+)"/.exec(root)![1].split(' ').map(Number);
    expect([x, y, w, h].every(Number.isFinite)).toBe(true);
    expect(w).toBeGreaterThan(0);
    expect(h).toBeGreaterThan(0);

    const layers = tower.layers.length;
    expect(count(svg, /<g class="iso-layer"/g)).toBe(layers);
    const groups = [...svg.matchAll(/<g class="iso-layer" data-layer="([^"]+)"/g)].map((m) => m[1]);
    expect(groups[0]).toBe(tower.layers[layers - 1].id);
    expect(groups[layers - 1]).toBe(tower.layers[0].id);

    const nodes = layout.layers.reduce((a, l) => a + Object.keys(l.nodes).length, 0);
    expect(count(svg, /<g class="iso-node"/g)).toBe(nodes);

    const layerOf = (key: string) => tower.layers.findIndex((l) => l.nodes.some((n) => n.key === key));
    const crossing = tower.links.filter((l) => layerOf(l.from) >= 0 && layerOf(l.to) >= 0 && layerOf(l.from) !== layerOf(l.to)).length;
    expect(count(svg, /class="iso-link"/g)).toBe(crossing);

    expect(svg).toContain('>L01</text>');
    expect(svg).toContain(`>L${String(layers).padStart(2, '0')}</text>`);
    expect(svg).not.toContain('<image');
    expect(svg).not.toContain('data:');

    expect(towerIso(tower, layout)).toBe(svg);
  });

  it('draws every link as a vertical move on screen: the control points share the end x and mirror the end heights', async () => {
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    const tower = workspace.towers[workspace.projects[0]];
    const svg = towerIso(tower, await layoutTower(tower));
    const paths = [...svg.matchAll(/<path class="iso-link" d="M([^"]+)"/g)].map((m) => m[1]);
    expect(paths.length).toBeGreaterThan(0);
    for (const d of paths) {
      const [x0, y0, x1, y1, x2, y2, x3, y3] = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
      expect(Math.abs(x1 - x0)).toBeLessThan(0.01);
      expect(Math.abs(x2 - x3)).toBeLessThan(0.01);
      expect(Math.abs((y1 - y0) + (y2 - y3))).toBeLessThan(0.02);
      expect(Math.abs(y1 - y0)).toBeGreaterThan(0);
    }
  });

  it('draws a one-layer tower as one layer group with its nodes and no link', async () => {
    const def = TowerSchema.parse({
      name: 'Solo',
      layers: [{ id: 'only', title: 'Only', nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: ['a -> b: x'] }],
    });
    const tower = await buildTower(def, 'solo', { read: async () => undefined }, []);
    const svg = towerIso(tower, await layoutTower(tower));
    expect(count(svg, /<g class="iso-layer"/g)).toBe(1);
    expect(count(svg, /<g class="iso-node"/g)).toBe(2);
    expect(count(svg, /class="iso-link"/g)).toBe(0);
  });
});
