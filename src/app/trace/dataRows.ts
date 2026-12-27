import type { TraceEvent, TracePhase, TraceRun, TraceStep } from '../../core/trace';
import { callTime } from './words';
import { clock, usd } from './time';

export type Level = 'events' | 'steps';

export type Column =
  | 'time'
  | 'phase'
  | 'who'
  | 'kind'
  | 'name'
  | 'model'
  | 'target'
  | 'duration'
  | 'cost'
  | 'inputTokens'
  | 'outputTokens'
  | 'result';

/** What a cell shows, and the value it sorts by; an unknown value has no text and no value. */
export interface Cell {
  text: string;
  value?: number | string;
}

export type Cells = Record<Column, Cell>;

export interface Row {
  event: TraceEvent;
  cells: Cells;
}

export const COLUMNS: readonly { key: Column; label: string; csvLabel?: string; number: boolean }[] = [
  { key: 'time', label: 'Time', number: false },
  { key: 'phase', label: 'Phase', number: false },
  { key: 'who', label: 'Who', number: false },
  { key: 'kind', label: 'Kind', number: false },
  { key: 'name', label: 'Name', number: false },
  { key: 'model', label: 'Model', number: false },
  { key: 'target', label: 'Target', number: false },
  { key: 'duration', label: 'Duration', csvLabel: 'Duration (ms)', number: true },
  { key: 'cost', label: 'Cost', csvLabel: 'Cost (USD)', number: true },
  { key: 'inputTokens', label: 'Input tokens', number: true },
  { key: 'outputTokens', label: 'Output tokens', number: true },
  { key: 'result', label: 'Result', number: false },
];

function text(value: string | undefined): Cell {
  return value === undefined ? { text: '' } : { text: value, value };
}

function num(value: number | undefined, show: (n: number) => string = String): Cell {
  return value === undefined ? { text: '' } : { text: show(value), value };
}

function resultOf(failed: boolean, cut: boolean): string {
  if (failed) return 'failed';
  return cut ? 'cut' : 'ok';
}

function phaseCell(phases: TracePhase[], index: number): Cell {
  const name = phases[index]?.name;
  return name === undefined ? { text: '' } : { text: name, value: index };
}

function eventCells(e: TraceEvent, phases: TracePhase[]): Cells {
  const run: TraceRun | undefined = e.run;
  return {
    time: num(e.start, (t) => clock(t)),
    phase: phaseCell(phases, e.phase),
    who: text(e.who),
    kind: text(e.kind),
    name: text(e.title),
    model: text(run?.model),
    target: text(e.step),
    duration: num(e.end - e.start, callTime),
    cost: num(run?.cost, usd),
    inputTokens: num(run?.inputTokens),
    outputTokens: num(run?.outputTokens),
    result: text(resultOf(e.failed, run?.steps.some((s) => s.cut) ?? false)),
  };
}

function stepCells(e: TraceEvent, run: TraceRun, s: TraceStep, phases: TracePhase[]): Cells {
  return {
    time: num(s.start, (t) => clock(t)),
    phase: phaseCell(phases, e.phase),
    who: text(e.who),
    kind: text(s.kind),
    name: text(s.name),
    model: text(run.model),
    target: text(s.target),
    duration: num(s.end - s.start, callTime),
    cost: num(s.cost, usd),
    inputTokens: num(s.inputTokens),
    outputTokens: num(s.outputTokens),
    result: text(resultOf(s.failed, s.cut)),
  };
}

/** The rows of the data table: one per event, or one per call and tool of the model runs. */
export function dataRows(events: TraceEvent[], level: Level, phases: TracePhase[]): Row[] {
  if (level === 'events') return events.map((event) => ({ event, cells: eventCells(event, phases) }));
  return events.flatMap((event) => {
    const run = event.run;
    if (run === undefined) return [];
    return run.steps.map((s) => ({ event, cells: stepCells(event, run, s, phases) }));
  });
}

/** The rows in order by `column`, descending when `down`; rows with no value stay last either way. */
export function sortRows(rows: Row[], column: Column, down: boolean): Row[] {
  const sign = down ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = a.cells[column].value;
    const y = b.cells[column].value;
    if (x === undefined || y === undefined) return Number(x === undefined) - Number(y === undefined);
    if (x === y) return 0;
    return (x < y ? -1 : 1) * sign;
  });
}

/** The rows where every word appears, ignoring case, in some column. */
export function filterRows(rows: Row[], words: string[]): Row[] {
  const wanted = words.map((w) => w.toLowerCase());
  return rows.filter((row) => {
    const texts = COLUMNS.map((c) => row.cells[c.key].text.toLowerCase());
    return wanted.every((w) => texts.some((t) => t.includes(w)));
  });
}

function isNumber(text: string): boolean {
  return text.trim() !== '' && Number.isFinite(Number(text));
}

function guard(text: string): string {
  return /^[=+\-@\t\r]/.test(text) && !isNumber(text) ? `'${text}` : text;
}

function quote(cell: string): string {
  return /[",\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
}

type ColumnDef = (typeof COLUMNS)[number];

function csvValue(column: ColumnDef, cell: Cell): string {
  const { value } = cell;
  if (value === undefined) return '';
  if (column.key === 'time') return new Date(value).toISOString();
  return column.number ? String(value) : guard(cell.text);
}

/**
 * The rows as CSV with a byte order mark and a header line, quoted per RFC 4180. Numbers and times are raw
 * values a spreadsheet can add up; text that could run as a formula gets a ' in front.
 */
export function toCsv(rows: Row[]): string {
  const header = COLUMNS.map((c) => quote(c.csvLabel ?? c.label));
  const body = rows.map((row) => COLUMNS.map((c) => quote(csvValue(c, row.cells[c.key]))));
  return '\uFEFF' + [header, ...body].map((line) => line.join(',')).join('\r\n');
}
