import type { TraceEvent, TraceJob } from '../../core/trace';
import { axisOf, focusedEvents, memo } from './selectors';
import { eventsOf, floorsOf, type FloorNode } from './view';
import { TONE } from './tones';

const GAP = 6.4;
const NAME_FRONT = 0.7;
const NAME_LIFT = 0.3;
const NAME_GAP = 1.6;
const STEP = 0.15;
const DIM = 'var(--plate)';
const OPEN = 'var(--live-run)';
const WHO_COLOUR: Record<TraceEvent['who'], string> = { model: 'var(--amber)', script: 'var(--dim)', person: 'var(--white)' };
const NODE_LIFT: Record<TraceEvent['who'], number> = { model: 0.14, script: 0.14, person: 0.55 };
const CELL_LIFT = (who: TraceEvent['who']): number => (who === 'person' ? 1.2 : 0.38);

export interface TowerView {
  picked: Set<string>;
  query: string;
  /** The open phase, by its index in the job: its floor and the floors below it stay, the floors above go. */
  phase?: number;
  event?: string;
  /** The ids the replay plays: while it runs, the events outside them are never lit. Empty means no clip. */
  clip?: string[];
}

/** One instance of a mesh: where it stands, its colour, the place it lights from, and the events it stands for. */
export interface TowerInstance {
  id: string;
  x: number;
  y: number;
  z: number;
  colour: string;
  litFrom: number;
  events: string[];
}

export interface TowerModel {
  /** `index` is the floor's place in the job, so a phase keeps its index when floors above it are left out. */
  floors: { index: number; title: string; y: number; width: number; depth: number }[];
  markers: Record<TraceEvent['who'], TowerInstance[]>;
  cells: TowerInstance[];
  lines: { points: [number, number, number][]; colour: string }[];
  names: { text: string; x: number; y: number; z: number }[];
}

function inStartOrder(job: TraceJob): TraceEvent[] {
  return [...eventsOf(job)].sort((a, b) => a.start - b.start);
}

const startsOf = memo((job: TraceJob): number[] => {
  const time = axisOf(job);
  return inStartOrder(job).map((e) => time.x(e.start));
});

/** How many events, in start order, the playhead has passed: all of them when there is no playhead. */
export function passedCount(job: TraceJob, head: number): number {
  const starts = startsOf(job);
  let lo = 0;
  let hi = starts.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (starts[mid] <= head) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** An instance's colour once the playhead has passed `passed` events: lit when its first event is among them, dim otherwise. */
export function colourAt(item: TowerInstance, passed: number): string {
  return item.litFrom < passed ? item.colour : DIM;
}

/** Names of the model runs on the open phase's floor; the open event's name is always kept. */
function namesOf(nodes: FloorNode[], y: number, open: string | undefined): TowerModel['names'] {
  const runs = nodes.flatMap((node) => node.events.flatMap((e) => (e.run ? [{ id: e.id, agent: e.run.agent, node }] : [])));
  runs.sort((a, b) => Number(b.id === open) - Number(a.id === open));
  const kept: TowerModel['names'] = [];
  for (const { agent, node } of runs) {
    const z = node.z + NAME_FRONT;
    const crowded = kept.some((k) => k.z === z && Math.abs(k.x - node.x) < NAME_GAP);
    if (crowded) continue;
    kept.push({ text: agent, x: node.x, y: y + NODE_LIFT[node.who] + NAME_LIFT, z });
  }
  return kept;
}

/**
 * The job as the 3D tower draws it: one floor per phase, the first at the top; a marker per node
 * and a cell per stacked mark. An event outside the pick and the search is dimmed, and so is one
 * the playhead has not passed (see `colourAt`). With a phase open, the floors above it are left out
 * and the floors below it are dimmed.
 */
export function towerModel(job: TraceJob, view: TowerView): TowerModel {
  const floors = floorsOf(job);
  const place = new Map(inStartOrder(job).map((e, i): [TraceEvent, number] => [e, i]));
  const focused = new Set(focusedEvents(eventsOf(job), view.picked, view.query));
  const clip = new Set(view.clip ?? []);
  const lights = (e: TraceEvent): boolean => focused.has(e) && (clip.size === 0 || clip.has(e.id));
  const litFrom = (events: TraceEvent[]): number =>
    Math.min(...events.filter(lights).map((e) => place.get(e) ?? Infinity));
  const yOf = (i: number) => ((floors.length - 1) / 2 - i) * GAP;
  const phase = view.phase;
  const names = phase === undefined ? [] : namesOf(floors[phase]?.nodes ?? [], yOf(phase), view.event);
  const model: TowerModel = { floors: [], markers: { model: [], script: [], person: [] }, cells: [], lines: [], names };

  floors.forEach((floor, i) => {
    if (phase !== undefined && i < phase) return;
    const y = yOf(i);
    const below = phase !== undefined && i > phase;
    model.floors.push({ index: i, title: floor.title, y, width: floor.w, depth: floor.d });
    for (const node of floor.nodes) {
      const ids = node.events.map((e) => e.id);
      const first = below ? Infinity : litFrom(node.events);
      const off = first === Infinity;
      const open = node.events.some((e) => e.id === view.event);
      const nodeColour = off ? DIM : open ? OPEN : node.failed ? TONE.fail : WHO_COLOUR[node.who];
      model.markers[node.who].push({ id: node.id, x: node.x, y: y + NODE_LIFT[node.who], z: node.z, colour: nodeColour, litFrom: first, events: ids });
      node.stack.forEach((mark, k) => {
        const cellColour = off ? DIM : TONE[mark];
        model.cells.push({ id: `${node.id}:${k}`, x: node.x, y: y + CELL_LIFT(node.who) + k * STEP, z: node.z, colour: cellColour, litFrom: first, events: ids });
      });
    }
    for (const edge of floor.edges) {
      model.lines.push({ points: edge.map(([x, z]): [number, number, number] => [x, y + 0.03, z]), colour: 'var(--amber)' });
    }
  });
  return model;
}
