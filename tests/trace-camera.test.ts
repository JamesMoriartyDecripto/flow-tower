import { describe, expect, it } from 'vitest';
import { distanceFor, framingOf, seenWidth, type Framing } from '../src/app/trace/framing';
import type { TowerModel } from '../src/app/trace/towerModel';

describe('seenWidth', () => {
  it('sees a square floor wider than its side, from the corner the camera looks from', () => {
    expect(seenWidth(10, 10)).toBeCloseTo(13.69, 2);
  });

  it('sees a long floor as its length projected onto the screen, not as its length', () => {
    expect(seenWidth(30, 0)).toBeCloseTo(25.86, 2);
  });
});

const model: TowerModel = {
  floors: [
    { index: 0, title: 'Plan', y: 6.4, width: 20, depth: 12 },
    { index: 1, title: 'Build', y: 0, width: 30, depth: 10 },
    { index: 2, title: 'Review', y: -6.4, width: 14, depth: 8 },
  ],
  markers: {
    model: [{ id: 'n1', x: 4, y: 6.54, z: -2, colour: 'var(--amber)', litFrom: 0, events: ['e1'] }],
    script: [],
    person: [],
  },
  cells: [{ id: 'c1', x: -5, y: 0.38, z: 3, colour: 'var(--amber)', litFrom: 0, events: ['e2'] }],
  lines: [],
  names: [],
};

describe('framingOf', () => {
  it('frames the whole job around the middle of its floors, wide and tall enough for all of them', () => {
    const whole = framingOf(model);
    expect(whole.target).toEqual([0, 0, 0]);
    expect(whole.width).toBeGreaterThanOrEqual(30);
    expect(whole.height).toBeGreaterThanOrEqual(12.8);
  });

  it('looks from a unit direction that is above and in front of the tower', () => {
    const [x, y, z] = framingOf(model).direction;
    expect(Math.hypot(x, y, z)).toBeCloseTo(1);
    expect(y).toBeGreaterThan(0);
    expect(z).toBeGreaterThan(0);
  });

  it('aims at the floor of a phase, and fits the floor', () => {
    const phase = framingOf(model, 2);
    expect(phase.target).toEqual([0, -6.4, 0]);
    expect(phase.width).toBeGreaterThanOrEqual(14);
    expect(phase.height).toBeGreaterThanOrEqual(8);
  });

  it('aims at the marker of an event, even when a phase is also open', () => {
    expect(framingOf(model, 1, 'e1').target).toEqual([4, 6.54, -2]);
  });

  it('aims at the cell of an event that stands as a stacked mark', () => {
    expect(framingOf(model, undefined, 'e2').target).toEqual([-5, 0.38, 3]);
  });

  it('falls back to the whole job for a phase or an event the model does not have', () => {
    expect(framingOf(model, 7)).toEqual(framingOf(model));
    expect(framingOf(model, undefined, 'missing')).toEqual(framingOf(model));
    expect(framingOf(model, 0)).not.toEqual(framingOf(model));
  });

  it('frames an event with its stack: the target at half its height, and at least 4 tall', () => {
    const stacked: TowerModel = {
      floors: [{ index: 0, title: 'Build', y: 0, width: 10, depth: 10 }],
      markers: {
        model: [
          { id: 'low', x: 1, y: 0, z: 1, colour: 'var(--amber)', litFrom: 0, events: [] },
          { id: 'high', x: 1, y: 10, z: 1, colour: 'var(--amber)', litFrom: 0, events: ['e'] },
        ],
        script: [],
        person: [],
      },
      cells: [],
      lines: [],
      names: [],
    };
    expect(framingOf(stacked, undefined, 'e')).toMatchObject({ target: [1, 5, 1], height: 14 });
    expect(framingOf(model, undefined, 'e1').height).toBe(4);
  });
});

describe('distanceFor', () => {
  const fov = 50;
  const tan = Math.tan((25 * Math.PI) / 180);

  it('backs off for a wide floor in a low window, so its width fits the free area', () => {
    const floor: Framing = { target: [0, 0, 0], direction: [0, 1, 0], width: 34, height: 14 };
    const distance = distanceFor(floor, fov, { w: 200, h: 250 }, { width: 1000, height: 300 });
    // The width is the binding side: 34 world units across 200 of the 300 px height at this distance.
    expect(distance).toBeCloseTo((34 * 300) / (2 * tan * 200), 6);
    expect(distance).toBeGreaterThan((14 * 300) / (2 * tan * 250));
  });

  it('backs off for a tall tower in a short window, so its height fits the free area', () => {
    const tower: Framing = { target: [0, 0, 0], direction: [0, 1, 0], width: 34, height: 28.94 };
    const distance = distanceFor(tower, fov, { w: 600, h: 300 }, { width: 1000, height: 800 });
    expect(distance).toBeCloseTo((28.94 * 800) / (2 * tan * 300), 6);
    expect(distance).toBeGreaterThan((34 * 800) / (2 * tan * 600));
  });
});
