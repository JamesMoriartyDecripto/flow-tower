import { describe, expect, it } from 'vitest';
import { docImages } from '../src/app/doc/DocImages';
import { layoutTower } from '../src/app/layout';
import { towerDoc } from '../src/core/doc';
import { loadLibrary } from '../src/core/loader';

describe('document images', () => {
  it('draws one cover map for the root tower, a 3D view per chapter and a drawing per layer', async () => {
    const { workspace } = await loadLibrary(['examples/dev-squad']);
    const root = workspace.projects[0];
    const doc = towerDoc(workspace, root, 2, { generator: 'test' });
    const layouts = Object.fromEntries(
      await Promise.all(doc.chapters.map(async (c) => [c.towerId, await layoutTower(workspace.towers[c.towerId])])),
    );
    const images = docImages(workspace, doc, layouts);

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
});
