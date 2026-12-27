import type { TraceEvent, TraceJob } from '../../core/trace';
import { axisOf, focusedEvents } from './selectors';
import { eventsOf, floorsOf, type Metric } from './view';
import { TONE } from './tones';

const GAP = 6.4;
const STEP = 0.15;
const DIM = 'var(--plate)';
const OPEN = 'var(--live-run)';
const WHO_COLOUR: Record<TraceEvent['who'], string> = { model: 'var(--amber)', script: 'var(--dim)', person: 'var(--white)' };
const NODE_LIFT: Record<TraceEvent['who'], number> = { model: 0.14, script: 0.14, person: 0.55 };
const CELL_LIFT = (who: TraceEvent['who']): number => (who === 'person' ? 1.2 : 0.38);

export interface TowerView {
  metric: Metric;
  compress: boolean;
  /** Playhead as a share of the axis; 1 means no playhead. */
  head: number;
  picked: Set<string>;
  query: string;
  event?: string;
}

/** One instance of a mesh: where it stands, its colour, and the events it stands for. */
export interface TowerInstance {
  id: string;
  x: number;
  y: number;
  z: number;
  colour: string;
  events: string[];
}

export interface TowerModel {
  floors: { title: string; y: number; width: number; depth: number }[];
  markers: Record<TraceEvent['who'], TowerInstance[]>;
  cells: TowerInstance[];
  lines: { points: [number, number, number][]; colour: string }[];
}

/**
 * The job as the 3D tower draws it: one floor per phase, the first at the top; a marker per node
 * and a cell per stacked mark. An event after the playhead, or outside the pick and the search, is dimmed.
 */
export function towerModel(job: TraceJob, view: TowerView): TowerModel {
  const floors = floorsOf(job, view.metric);
  const time = axisOf(job, view.compress);
  const focused = new Set(focusedEvents(eventsOf(job), view.picked, view.query));
  const dimmed = (e: TraceEvent) => !focused.has(e) || (view.head < 1 && time.x(e.start) > view.head);
  const model: TowerModel = { floors: [], markers: { model: [], script: [], person: [] }, cells: [], lines: [] };

  floors.forEach((floor, i) => {
    const y = ((floors.length - 1) / 2 - i) * GAP;
    model.floors.push({ title: floor.title, y, width: floor.w, depth: floor.d });
    for (const node of floor.nodes) {
      const ids = node.events.map((e) => e.id);
      const off = node.events.every(dimmed);
      const open = node.events.some((e) => e.id === view.event);
      const nodeColour = off ? DIM : open ? OPEN : node.failed ? TONE.fail : WHO_COLOUR[node.who];
      model.markers[node.who].push({ id: node.id, x: node.x, y: y + NODE_LIFT[node.who], z: node.z, colour: nodeColour, events: ids });
      node.stack.forEach((mark, k) => {
        const cellColour = off ? DIM : open ? OPEN : TONE[mark];
        model.cells.push({ id: `${node.id}:${k}`, x: node.x, y: y + CELL_LIFT(node.who) + k * STEP, z: node.z, colour: cellColour, events: ids });
      });
    }
    for (const edge of floor.edges) {
      model.lines.push({ points: edge.map(([x, z]): [number, number, number] => [x, y + 0.03, z]), colour: 'var(--amber)' });
    }
  });
  return model;
}
