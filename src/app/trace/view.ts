import type {
  TraceEvent,
  TraceFinding,
  TraceJob,
  TracePhase,
  TraceStep,
} from '../../core/trace';
import type { TimeAxis } from './time';

export type Metric = 'actions' | 'cost' | 'time' | 'tokens';

/** What one cell of a floor node shows: a step tone, a finding severity, or a share of a measure. */
export type Mark = 'fail' | TraceStep['tone'] | TraceFinding['severity'] | 'measure';

export type Point = [number, number];

export interface FloorNode {
  id: string;
  events: TraceEvent[];
  who: TraceEvent['who'];
  label: string;
  start: number;
  end: number;
  failed: boolean;
  stack: Mark[];
  x: number;
  z: number;
}

export interface Floor {
  title: string;
  events: TraceEvent[];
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
const CELLS = 24;
const ROWS = 4;
const ROLE_ORDER = ['person', 'architect', 'researcher', 'coder', 'tester', 'reviewer', 'security', 'verifier', 'script'];

type Measure = (e: TraceEvent) => number | undefined;

const MEASURES: Record<Metric, Measure | undefined> = {
  actions: undefined,
  cost: (e) => e.run?.cost,
  time: (e) => e.end - e.start,
  tokens: (e) => e.run?.inputTokens,
};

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

function rankOf(track: string): number {
  if (track === 'script') return ROLE_ORDER.length;
  const index = ROLE_ORDER.indexOf(track);
  return index < 0 ? 50 : index;
}

/** The lanes of a job's events: the person first, known roles in order, the script last. */
export function tracksOf(events: TraceEvent[]): string[] {
  return [...new Set(events.map(trackOf))].sort((a, b) => rankOf(a) - rankOf(b));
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

function stackOf(e: TraceEvent, measure: Measure | undefined, largest: number): Mark[] {
  if (!e.run) return [];
  if (measure) {
    const value = measure(e);
    if (value === undefined) return [];
    return Array<Mark>(Math.max(1, Math.round((CELLS * value) / largest))).fill('measure');
  }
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

function nodeOf(group: TraceEvent[], measure: Measure | undefined, largest: number): Omit<FloorNode, 'x' | 'z'> {
  const [first] = group;
  const label = group.length === 1 ? shortLabel(first) : `${group.length} ${first.who === 'person' ? 'records' : 'script events'}`;
  return {
    id: `n${first.id}`,
    events: group,
    who: first.who,
    label,
    start: first.start,
    end: Math.max(...group.map((e) => e.end)),
    failed: group.some((e) => e.failed),
    stack: stackOf(first, measure, largest),
  };
}

function shortLabel(e: TraceEvent): string {
  if (e.run && e.run.agent !== 'coder') return e.run.agent;
  return e.title.replace(/^[\w-]+: /, '').replace(/^.*, step (\S+)$/, '$1');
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

/** One floor per phase: its events as nodes on a grid, sized by `metric` where the metric has a value. */
export function floorsOf(job: TraceJob, metric: Metric): Floor[] {
  const measure = MEASURES[metric];
  const largest = Math.max(
    1e-9,
    ...job.phases.flatMap((p) => p.events.flatMap((e) => (measure && e.run && measure(e) !== undefined ? [measure(e) as number] : []))),
  );
  return job.phases.map((phase) => {
    const nodes = groupEvents(phase.events).map((g) => nodeOf(g, measure, largest));
    return { title: phase.name, events: phase.events, ...layout(nodes) };
  });
}
