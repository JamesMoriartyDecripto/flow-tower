import { describe, expect, it } from 'vitest';
import { docImages, PAPER, printedLabelPt } from '../src/app/doc/DocImages';
import { layoutTower } from '../src/app/layout';
import { slug, towerSvg } from '../src/app/exportSvg';
import { towerDoc } from '../src/core/doc';
import { loadLibrary } from '../src/core/loader';

const ratio = (svg: string) => {
  const [w, h] = /viewBox="0 0 (\S+) (\S+)"/.exec(svg)!.slice(1).map(Number);
  return w / h;
};

describe('document images', () => {
  it('draws one cover map for the root tower, a 3D view per chapter and a drawing per layer', async () => {
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    const root = workspace.projects[0];
    const doc = towerDoc(workspace, root, 2, { generator: 'test' });
    const layouts = Object.fromEntries(
      await Promise.all(doc.chapters.map(async (c) => [c.towerId, await layoutTower(workspace.towers[c.towerId])])),
    );
    const images = await docImages(workspace, doc, layouts);

    expect(Object.keys(images.covers)).toEqual([root]);
    expect(images.covers[root].startsWith('<svg')).toBe(true);

    for (const c of doc.chapters) {
      const view = images.towers[c.towerId];
      expect(view.startsWith('<svg')).toBe(true);
      expect(view).toContain('class="iso-layer"');
    }

    const layerIds = doc.chapters.flatMap((c) => c.layers.map((l) => l.id));
    expect(Object.keys(images.layers).sort()).toEqual([...new Set(layerIds)].sort());
  });

  it('gives every marker in the cover and layer drawings an id no other drawing on the page uses', async () => {
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    const doc = towerDoc(workspace, workspace.projects[0], 2, { generator: 'test' });
    const layouts = Object.fromEntries(
      await Promise.all(doc.chapters.map(async (c) => [c.towerId, await layoutTower(workspace.towers[c.towerId])])),
    );
    const images = await docImages(workspace, doc, layouts);
    const ids = Object.values({ ...images.covers, ...images.layers })
      .flatMap((svg) => [...svg.matchAll(/<marker id="([^"]+)"/g)].map((m) => m[1]));
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('measures a one-line layer that prints under 7 pt, and not the first layer of the same tower', async () => {
    const { workspace } = await loadLibrary(['examples/airline-support']);
    const tower = workspace.towers[workspace.projects[0]];
    const layout = await layoutTower(tower);
    const agents = tower.layers.find((l) => l.id === 'agents')!;

    expect(printedLabelPt(layout.layers[agents.index])).toBeLessThan(7);
    expect(printedLabelPt(layout.layers[0])).toBeGreaterThanOrEqual(7);
  });

  it('draws a layer too wide to read wrapped, and keeps a layer that reads well as one line', async () => {
    const { workspace } = await loadLibrary(['examples/airline-support']);
    const root = workspace.projects[0];
    const doc = towerDoc(workspace, root, 2, { generator: 'test' });
    const layouts = Object.fromEntries(
      await Promise.all(doc.chapters.map(async (c) => [c.towerId, await layoutTower(workspace.towers[c.towerId])])),
    );
    const images = await docImages(workspace, doc, layouts);
    const tower = workspace.towers[root];
    const layout = layouts[root];
    const chapter = doc.chapters.find((c) => c.towerId === root)!;
    const agents = tower.layers.find((l) => l.id === 'agents')!;
    const agentsSection = chapter.layers.find((l) => l.index === agents.index)!;
    const first = chapter.layers.find((l) => l.index === tower.layers[0].index)!;
    const bare = { palette: PAPER, bare: true, fluid: true };

    const oneLine = towerSvg(tower, layout, { ...bare, layers: [agents.index] });
    expect(ratio(images.layers[agentsSection.id])).toBeLessThan(ratio(oneLine));
    expect(images.layers[first.id]).toBe(
      towerSvg(tower, layout, { ...bare, layers: [first.index], idPrefix: `${slug(first.id)}-` }),
    );
  });
});
