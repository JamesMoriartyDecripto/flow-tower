import type {
  TraceEvent,
  TraceFinding,
  TraceJob,
  TracePhase,
  TraceStep,
} from '../../core/trace';
import type { TimeAxis } from './time';

/** What one cell of a floor node shows: a step tone, a finding severity, or a share of a measure. */
export type Mark = 'fail' | TraceStep['tone'] | TraceFinding['severity'] | 'measure';

export type Point = [number, number];

export interface FloorNode {
  id: string;
  events: TraceEvent[];
  who: TraceEvent['who'];
  failed: boolean;
  stack: Mark[];
  x: number;
  z: number;
}

export interface Floor {
  title: string;
  w: number;
  d: number;
  nodes: FloorNode[];
  edges: Point[][];
}

export interface PhaseSpan {
  index: number;
  name: string;
  kind: TracePhase['kind'];
  from: number;
  to: number;
}

const COLS = 9;
const DX = 3.4;
const DZ = 5;
const ROWS = 4;

export function toneOf(step: TraceStep): Mark {
  return step.failed ? 'fail' : step.tone;
}

export function toolsOf(event: TraceEvent): TraceStep[] {
  return event.run?.steps.filter((s) => s.kind === 'tool') ?? [];
}

export function isProblem(event: TraceEvent): boolean {
  return event.failed || event.run?.verdict === 'changes' || !!event.run?.findings.some((f) => f.severity === 'high');
}

export const eventsOf = (job: TraceJob): TraceEvent[] => job.phases.flatMap((p) => p.events);

export function trackOf(event: TraceEvent): string {
  return event.run?.agent ?? event.who;
}

function groupRank(track: string): number {
  if (track === 'person') return 0;
  return track === 'script' ? 2 : 1;
}

/**
 * The lanes of a job's events: the person first, then the agents in the order of their first start
 * (same start: by name), the script last.
 */
export function tracksOf(events: TraceEvent[]): string[] {
  const firstStart = new Map<string, number>();
  for (const e of events) {
    const track = trackOf(e);
    firstStart.set(track, Math.min(firstStart.get(track) ?? e.start, e.start));
  }
  return [...firstStart.keys()].sort(
    (a, b) =>
      groupRank(a) - groupRank(b) ||
      (firstStart.get(a) ?? 0) - (firstStart.get(b) ?? 0) ||
      a.localeCompare(b),
  );
}

/** Events that overlap in time go on separate rows, so none hides another. Past four rows they share the last. */
export function rowsOf(events: TraceEvent[]): { row: Map<TraceEvent, number>; n: number } {
  const ends: number[] = [];
  const row = new Map<TraceEvent, number>();
  for (const e of events) {
    const free = ends.findIndex((end) => end <= e.start);
    const r = free < 0 ? Math.min(ends.length, ROWS - 1) : free;
    ends[r] = Math.max(ends[r] ?? 0, e.end);
    row.set(e, r);
  }
  return { row, n: Math.max(1, ends.length) };
}

/** Each phase from its first event to the first event of the next. */
export function phaseSpans(job: TraceJob, axis: TimeAxis): PhaseSpan[] {
  return job.phases.map((phase, index) => {
    const next = job.phases[index + 1];
    return {
      index,
      name: phase.name,
      kind: phase.kind,
      from: axis.x(phase.events[0].start),
      to: next ? axis.x(next.events[0].start) : 1,
    };
  });
}

function stackOf(e: TraceEvent): Mark[] {
  if (!e.run) return [];
  return e.run.verdict ? e.run.findings.map((f) => f.severity) : toolsOf(e).map(toneOf);
}

/** Script events and person records of one who, in a row, form one node; a run is always its own node. */
function groupEvents(events: TraceEvent[]): TraceEvent[][] {
  const groups: TraceEvent[][] = [];
  for (const e of events) {
    const last = groups.at(-1);
    const first = last?.[0];
    if (last && first && !e.run && !first.run && first.who === e.who) last.push(e);
    else groups.push([e]);
  }
  return groups;
}

function nodeOf(group: TraceEvent[]): Omit<FloorNode, 'x' | 'z'> {
  const [first] = group;
  return {
    id: `n${first.id}`,
    events: group,
    who: first.who,
    failed: group.some((e) => e.failed),
    stack: stackOf(first),
  };
}

function layout(nodes: Omit<FloorNode, 'x' | 'z'>[]): { nodes: FloorNode[]; edges: Point[][]; w: number; d: number } {
  const rows = Math.ceil(nodes.length / COLS);
  const cols = Math.min(COLS, nodes.length);
  const placed = nodes.map((node, k) => ({
    ...node,
    x: ((k % COLS) - (cols - 1) / 2) * DX,
    z: (Math.floor(k / COLS) - (rows - 1) / 2) * DZ,
  }));
  const edges = placed.slice(1).map((n, k): Point[] => {
    const a = placed[k];
    if (a.z === n.z) return [[a.x, a.z], [n.x, n.z]];
    const mid = (a.z + n.z) / 2;
    return [[a.x, a.z], [a.x, mid], [n.x, mid], [n.x, n.z]];
  });
  return { nodes: placed, edges, w: Math.max(cols * DX, 8), d: Math.max(rows * DZ, 4) };
}

/** One floor per phase: its events as nodes on a grid. */
export function floorsOf(job: TraceJob): Floor[] {
  return job.phases.map((phase) => {
    const nodes = groupEvents(phase.events).map(nodeOf);
    return { title: phase.name, ...layout(nodes) };
  });
}
