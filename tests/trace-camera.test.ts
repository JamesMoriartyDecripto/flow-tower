import { describe, expect, it } from 'vitest';
import { framingOf } from '../src/app/trace/framing';
import type { TowerModel } from '../src/app/trace/towerModel';

const model: TowerModel = {
  floors: [
    { title: 'Plan', y: 6.4, width: 20, depth: 12 },
    { title: 'Build', y: 0, width: 30, depth: 10 },
    { title: 'Review', y: -6.4, width: 14, depth: 8 },
  ],
  markers: {
    model: [{ id: 'n1', x: 4, y: 6.54, z: -2, colour: 'var(--amber)', events: ['e1'] }],
    script: [],
    person: [],
  },
  cells: [{ id: 'c1', x: -5, y: 0.38, z: 3, colour: 'var(--amber)', events: ['e2'] }],
  lines: [],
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
});
