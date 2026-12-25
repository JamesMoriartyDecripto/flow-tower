import { describe, expect, it } from 'vitest';
import { layerRest, lensTarget } from '../src/app/scene/lens';
import { LAYER_GAP } from '../src/app/theme';

describe('layer rest position', () => {
  it('centers the tower view: first and last layers sit symmetric around 0', () => {
    const n = 9;
    const first = layerRest(0, 1, 'tower', n, 10, 10);
    const last = layerRest(n - 1, 1, 'tower', n, 10, 10);
    expect(first.y).toBeCloseTo(-last.y, 9);
    expect(first.y).toBeCloseTo(((n - 1) * LAYER_GAP) / 2, 9);
  });

  it('spaces consecutive tower layers by LAYER_GAP times the explode factor', () => {
    const explode = 2.5;
    for (let i = 0; i < 4; i++) {
      const a = layerRest(i, explode, 'tower', 6, 10, 10);
      const b = layerRest(i + 1, explode, 'tower', 6, 10, 10);
      expect(a.y - b.y).toBeCloseTo(LAYER_GAP * explode, 9);
    }
  });

  it('equals the lens target in map view', () => {
    const target = lensTarget(3, 1, undefined, 'map', 5, 12, 8);
    expect(layerRest(3, 1, 'map', 5, 12, 8)).toEqual({ x: target.x, y: target.y, z: target.z });
  });
});
