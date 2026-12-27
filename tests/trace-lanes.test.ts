import { describe, expect, it } from 'vitest';
import { drawnRange, drawnStill, layerStyle } from '../src/app/trace/barModel';

describe('drawnRange', () => {
  it('widens a visible part by one of its widths on each side', () => {
    const [a, b] = drawnRange([0.4, 0.5]);
    expect(a).toBeCloseTo(0.3);
    expect(b).toBeCloseTo(0.6);
  });

  it('stops at the start of the axis', () => {
    const [a, b] = drawnRange([0, 0.2]);
    expect(a).toBe(0);
    expect(b).toBeCloseTo(0.4);
  });

  it('stops at the end of the axis', () => {
    const [a, b] = drawnRange([0.8, 1]);
    expect(a).toBeCloseTo(0.6);
    expect(b).toBe(1);
  });
});

describe('drawnStill', () => {
  const drawn: [number, number] = [0.3, 0.6];

  it('keeps a range inside the drawn part that is at least a sixth of it', () => {
    expect(drawnStill(drawn, [0.4, 0.5])).toBe(true);
  });

  it('refuses a range that reaches outside the drawn part', () => {
    expect(drawnStill(drawn, [0.2, 0.5])).toBe(false);
  });

  it('keeps a range at the zoom limit of a sixth, and refuses one just past it', () => {
    expect(drawnStill(drawn, [0.4, 0.45])).toBe(true);
    expect(drawnStill(drawn, [0.4, 0.44])).toBe(false);
  });
});

describe('layerStyle', () => {
  it('sizes the layer as a share of the lane and shifts it by its own width', () => {
    const style = layerStyle([0.3, 0.6], [0.4, 0.5]);
    expect(style.width).toBeCloseTo(300);
    expect(style.x).toBeCloseTo(-33.333, 2);
  });
});

describe('a point on the axis in the lane', () => {
  const ranges: [number, number][] = [
    [0.4, 0.5],
    [0, 0.2],
    [0.9, 1],
  ];

  it.each(ranges)('lands at the same share of the lane for visible part %s-%s, placed by range or by layer', (a, b) => {
    const drawn = drawnRange([a, b]);
    const style = layerStyle(drawn, [a, b]);
    const layerLeft = (style.x / 100) * (style.width / 100);
    const layerWidth = style.width / 100;
    for (const p of [a, (a + b) / 2, b]) {
      const share = (p - a) / (b - a);
      const byLayer = layerLeft + ((p - drawn[0]) / (drawn[1] - drawn[0])) * layerWidth;
      expect(byLayer).toBeCloseTo(share, 9);
    }
  });
});
