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

/** The smallest share of the window the 3D view may keep free of panels before it uses the whole canvas. */
export const MIN_FREE = 0.12;

/** How wide a floor looks on screen from the camera's side: its width and depth projected onto the screen's horizontal. */
export function seenWidth(width: number, depth: number): number {
  const [x, , z] = DIRECTION;
  return (width * z + depth * x) / Math.hypot(x, z);
}

function instancesOf(model: TowerModel): TowerInstance[] {
  return [...model.markers.model, ...model.markers.script, ...model.markers.person, ...model.cells];
}

function eventInstance(model: TowerModel, id: string): TowerInstance | undefined {
  return instancesOf(model).find((i) => i.events.includes(id));
}

function wholeJob(model: TowerModel): Framing {
  const ys = model.floors.map((f) => f.y);
  const top = Math.max(0, ...ys);
  const bottom = Math.min(0, ...ys);
  const stackTop = Math.max(top, ...instancesOf(model).map((i) => i.y));
  const widest = Math.max(0, ...model.floors.map((f) => f.width));
  const deepest = Math.max(0, ...model.floors.map((f) => f.depth));
  return { target: [0, (top + bottom) / 2, 0], direction: DIRECTION, width: seenWidth(widest + PAD * 2, deepest + PAD * 2), height: stackTop - bottom + deepest + PAD * 2 };
}

function stackFraming(model: TowerModel, instance: TowerInstance): Framing {
  const column = instancesOf(model).filter((i) => i.x === instance.x && i.z === instance.z).map((i) => i.y);
  const bottom = Math.min(...column);
  const top = Math.max(...column);
  return { target: [instance.x, (bottom + top) / 2, instance.z], direction: DIRECTION, width: PAD * 2, height: Math.max(4, top - bottom + PAD * 2) };
}

/**
 * The camera goal for the whole job, one phase (a floor, by index) or one event (by id). An event that is
 * in the model wins over the phase; a phase or event that is not in the model falls back to the next one.
 */
export function framingOf(model: TowerModel, phase?: number, event?: string): Framing {
  const instance = event === undefined ? undefined : eventInstance(model, event);
  if (instance) return stackFraming(model, instance);
  const floor = phase === undefined ? undefined : model.floors.find((f) => f.index === phase);
  if (floor) return { target: [0, floor.y, 0], direction: DIRECTION, width: seenWidth(floor.width + PAD * 2, floor.depth + PAD * 2), height: floor.depth + PAD * 2 };
  return wholeJob(model);
}

/**
 * The camera distance at which the framing fits the free area of the viewport (CSS pixels). The height fits
 * through the vertical angle; the width fits through the pixels one world unit covers at that distance.
 */
export function distanceFor(framing: Framing, fovDegrees: number, free: { w: number; h: number }, viewport: { width: number; height: number }): number {
  const tan = Math.tan((fovDegrees / 2) * (Math.PI / 180));
  const pixelsPerDistance = viewport.height / (2 * tan);
  return Math.max((framing.height * pixelsPerDistance) / free.h, (framing.width * pixelsPerDistance) / free.w);
}
