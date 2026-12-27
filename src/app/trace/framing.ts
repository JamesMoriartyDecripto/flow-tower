import type { TowerInstance, TowerModel } from './towerModel';

/** Where the camera looks in the trace space, from which side, and the size it must fit (world units). */
export interface Framing {
  target: [number, number, number];
  /** Unit vector from the target toward the camera. */
  direction: [number, number, number];
  width: number;
  height: number;
}

const PAD = 2;
const LENGTH = Math.hypot(0.5, 0.32, 0.85);
const DIRECTION: [number, number, number] = [0.5 / LENGTH, 0.32 / LENGTH, 0.85 / LENGTH];

function eventInstance(model: TowerModel, id: string): TowerInstance | undefined {
  return [...model.markers.model, ...model.markers.script, ...model.markers.person, ...model.cells].find((i) => i.events.includes(id));
}

function wholeJob(model: TowerModel): Framing {
  const ys = model.floors.map((f) => f.y);
  const top = Math.max(0, ...ys);
  const bottom = Math.min(0, ...ys);
  const widest = Math.max(0, ...model.floors.map((f) => f.width));
  return { target: [0, (top + bottom) / 2, 0], direction: DIRECTION, width: widest + PAD * 2, height: top - bottom + PAD * 2 };
}

/**
 * The camera goal for the whole job, one phase (a floor, by index) or one event (by id). An event that is
 * in the model wins over the phase; a phase or event that is not in the model falls back to the next one.
 */
export function framingOf(model: TowerModel, phase?: number, event?: string): Framing {
  const instance = event === undefined ? undefined : eventInstance(model, event);
  if (instance) return { target: [instance.x, instance.y, instance.z], direction: DIRECTION, width: PAD * 2, height: PAD * 2 };
  const floor = phase === undefined ? undefined : model.floors[phase];
  if (floor) return { target: [0, floor.y, 0], direction: DIRECTION, width: floor.width + PAD * 2, height: floor.depth + PAD * 2 };
  return wholeJob(model);
}
