import type { TraceEvent, TracePhase, TraceRun, TraceStep } from '../../core/trace';
import { checkFate } from './stats';

const FILE_ROWS = 12;
const PHASE_COLUMNS = 8;
const TOOL_ROWS = 10;

export interface FileCell {
  edits: number;
  objections: number;
  runs: TraceEvent[];
}

export interface FileRow {
  file: string;
  cells: FileCell[];
}

export interface FileTable {
  phases: string[];
  rows: FileRow[];
  files: number;
  hiddenPhases: number;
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
  runs: TraceEvent[];
  failedRuns: TraceEvent[];
}

export interface FailedTarget {
  target: string;
  times: number;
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

/**
 * Per file, each phase: the runs that edited it, the objections that name it and the runs behind them.
 * With more than 8 phases, only the last 8 where any file was edited or named are shown.
 * Files are ranked over those phases by the phases after their first edit that edited them again, then by objections, then by edits.
 * A file with nothing in the shown phases is left out, and at most 12 are listed; `files` counts every file.
 */
export function fileTable(phases: TracePhase[]): FileTable {
  const byFile = new Map<string, FileCell[]>();
  const cell = (file: string, i: number): FileCell => {
    const cells = byFile.get(file) ?? phases.map(() => ({ edits: 0, objections: 0, runs: [] }));
    byFile.set(file, cells);
    return cells[i];
  };
  phases.forEach((phase, i) => {
    for (const event of phase.events) {
      if (!event.run) continue;
      const { files, findings } = event.run;
      const named = findings.flatMap((f) => (f.file === undefined ? [] : [withoutLine(f.file)]));
      for (const file of new Set(files)) cell(file, i).edits++;
      for (const file of named) cell(file, i).objections++;
      for (const file of new Set([...files, ...named])) {
        const c = cell(file, i);
        c.runs = addRun(c.runs, event);
      }
    }
  });
  const editedIn = (cells: FileCell[]) => cells.filter((c) => c.edits > 0).length;
  const again = (cells: FileCell[]) => Math.max(0, editedIn(cells) - 1);
  const objections = (cells: FileCell[]) => cells.reduce((sum, c) => sum + c.objections, 0);
  const editRuns = (cells: FileCell[]) => cells.reduce((sum, c) => sum + c.edits, 0);
  const all = phases.map((_, i) => i);
  const touchedIn = (i: number) => [...byFile.values()].some((cells) => cells[i].edits + cells[i].objections > 0);
  const shown = phases.length > PHASE_COLUMNS ? all.filter(touchedIn).slice(-PHASE_COLUMNS) : all;
  const rows = [...byFile]
    .map(([file, cells]) => ({ file, cells: shown.map((i) => cells[i]) }))
    .filter((row) => row.cells.some((c) => c.edits + c.objections > 0))
    .sort((a, b) => again(b.cells) - again(a.cells) || objections(b.cells) - objections(a.cells) || editRuns(b.cells) - editRuns(a.cells))
    .slice(0, FILE_ROWS);
  return {
    phases: shown.map((i) => phases[i].name),
    rows,
    files: byFile.size,
    hiddenPhases: phases.length - shown.length,
  };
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

function addRun(runs: TraceEvent[], event: TraceEvent): TraceEvent[] {
  return runs.at(-1) === event ? runs : [...runs, event];
}

/** The most used tools by name, at most ten, with their calls, failed calls, and the runs that made them (the failed ones too). */
export function topTools(events: TraceEvent[]): ToolRow[] {
  const byName = new Map<string, ToolRow>();
  for (const event of events) {
    if (!event.run) continue;
    for (const step of toolSteps(event.run)) {
      const row = byName.get(step.name) ?? { name: step.name, calls: 0, failed: 0, runs: [], failedRuns: [] };
      byName.set(step.name, {
        ...row,
        ...addStep(row, step),
        runs: addRun(row.runs, event),
        failedRuns: step.failed ? addRun(row.failedRuns, event) : row.failedRuns,
      });
    }
  }
  return [...byName.values()].sort(byCallsDesc).slice(0, TOOL_ROWS);
}

/** The targets of failed tool calls, the most failures first; a call with no target counts under its tool's name. */
export function failedTargets(events: TraceEvent[]): FailedTarget[] {
  const byTarget = new Map<string, number>();
  for (const run of runsIn(events)) {
    for (const step of toolSteps(run)) {
      if (!step.failed) continue;
      const target = step.target || step.name.replaceAll('_', ' ');
      byTarget.set(target, (byTarget.get(target) ?? 0) + 1);
    }
  }
  return [...byTarget].map(([target, times]) => ({ target, times })).sort((a, b) => b.times - a.times);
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

/** Whether the Work section has anything to draw: a file, a tool call, or a run that started a check. */
export function hasWork(phases: TracePhase[]): boolean {
  const events = phases.flatMap((p) => p.events);
  const checks = Object.values(checkCounts(events)).reduce((sum, n) => sum + n, 0);
  return fileTable(phases).rows.length > 0 || topTools(events).length > 0 || checks > 0;
}
