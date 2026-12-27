import type { TraceEvent, TracePhase, TraceRun, TraceStep } from '../../core/trace';
import { checkFate, toneCounts } from './stats';

export const MIX_TONES = ['read', 'edit', 'check', 'fail'] as const;
export type MixTone = (typeof MIX_TONES)[number];

const FILE_ROWS = 16;
const TOOL_ROWS = 10;

export interface FileCell {
  edits: number;
  objections: number;
}

export interface FileRow {
  file: string;
  cells: FileCell[];
}

export interface FileTable {
  phases: string[];
  rows: FileRow[];
  files: number;
}

export interface Tally {
  calls: number;
  failed: number;
}

export interface WorkerRow extends Tally {
  who: string;
}

export interface ToolRow extends Tally {
  name: string;
}

export interface PhaseMix {
  name: string;
  counts: Record<MixTone, number>;
  total: number;
}

function runsIn(events: TraceEvent[]): TraceRun[] {
  return events.flatMap((e) => (e.run ? [e.run] : []));
}

function toolSteps(run: TraceRun): TraceStep[] {
  return run.steps.filter((s) => s.kind === 'tool');
}

function addStep(tally: Tally, step: TraceStep): Tally {
  return { calls: tally.calls + 1, failed: tally.failed + (step.failed ? 1 : 0) };
}

function byCallsDesc<T extends Tally>(a: T, b: T): number {
  return b.calls - a.calls;
}

function withoutLine(fileRef: string): string {
  return fileRef.replace(/:\d+(-\d+)?$/, '');
}

/** Per file, each phase: the runs that edited it and the objections that name it. Files come first by runs that edited them, then by phases that touched them, then by objections. */
export function fileTable(phases: TracePhase[]): FileTable {
  const byFile = new Map<string, FileCell[]>();
  const cell = (file: string, i: number): FileCell => {
    const cells = byFile.get(file) ?? phases.map(() => ({ edits: 0, objections: 0 }));
    byFile.set(file, cells);
    return cells[i];
  };
  phases.forEach((phase, i) => {
    for (const run of runsIn(phase.events)) {
      for (const file of new Set(run.files)) cell(file, i).edits++;
      for (const f of run.findings) if (f.file !== undefined) cell(withoutLine(f.file), i).objections++;
    }
  });
  const touched = (cells: FileCell[]) => cells.filter((c) => c.edits + c.objections > 0).length;
  const edits = (cells: FileCell[]) => cells.reduce((sum, c) => sum + c.edits, 0);
  const objections = (cells: FileCell[]) => cells.reduce((sum, c) => sum + c.objections, 0);
  const rows = [...byFile]
    .sort(([, a], [, b]) => edits(b) - edits(a) || touched(b) - touched(a) || objections(b) - objections(a))
    .slice(0, FILE_ROWS)
    .map(([file, cells]) => ({ file, cells }));
  return { phases: phases.map((p) => p.name), rows, files: byFile.size };
}

/** Tool calls and failed calls per agent and model, the most calls first. */
export function workers(events: TraceEvent[]): WorkerRow[] {
  const byWho = new Map<string, Tally>();
  for (const run of runsIn(events)) {
    const who = [run.agent, run.model].filter(Boolean).join(' · ');
    byWho.set(who, toolSteps(run).reduce(addStep, byWho.get(who) ?? { calls: 0, failed: 0 }));
  }
  return [...byWho].map(([who, t]) => ({ who, ...t })).sort(byCallsDesc);
}

/** The most used tools by name, at most ten, with their calls and failed calls. */
export function topTools(events: TraceEvent[]): ToolRow[] {
  const byName = new Map<string, Tally>();
  for (const run of runsIn(events)) {
    for (const step of toolSteps(run)) {
      byName.set(step.name, addStep(byName.get(step.name) ?? { calls: 0, failed: 0 }, step));
    }
  }
  return [...byName]
    .map(([name, t]) => ({ name, ...t }))
    .sort(byCallsDesc)
    .slice(0, TOOL_ROWS);
}

/** Tool calls of each phase by kind, for the phases that made any call. */
export function phaseMix(phases: TracePhase[]): PhaseMix[] {
  return phases
    .map((phase) => {
      const counts = toneCounts(phase.events);
      return { name: phase.name, counts, total: MIX_TONES.reduce((sum, t) => sum + counts[t], 0) };
    })
    .filter((row) => row.total > 0);
}

/** How many runs started a check and passed at once, passed after a fix, or still failed at the end. */
export function checkCounts(events: TraceEvent[]): Record<'first' | 'recovered' | 'failing', number> {
  const counts = { first: 0, recovered: 0, failing: 0 };
  for (const run of runsIn(events)) {
    const fate = checkFate(run);
    if (fate !== 'none') counts[fate]++;
  }
  return counts;
}
