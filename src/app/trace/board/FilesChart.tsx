import type { FileCell, FileRow, FileTable } from '../workRows';
import type { TraceEvent } from '../../../core/trace';
import { Card, Legend } from '../chartParts';
import { fit } from '../../exportSvg';
import { countOf } from '../words';
import { CHAR_PX, Chart, Label, Mark, fitText } from './Chart';

const ROW = 29;
const LABEL_MAX = 220;
const CELL_MIN = 34;
const GAP = 2;
const RING = 12;
const TEXT_MIN = 70;
const EDIT_BLUE = '#78a5e1';

function labelWidth(width: number): number {
  return Math.min(LABEL_MAX, 0.3 * width);
}

function cellsX(width: number): number {
  return labelWidth(width) + 8;
}

/** How many of the last phases fit in a chart `width` px wide; the earlier ones are left out. */
export function phasesThatFit(width: number, phases: string[]): number {
  const columns = Math.max(0, Math.floor((width - cellsX(width) - 4 + GAP) / (CELL_MIN + GAP)));
  return Math.min(columns, phases.length);
}

/** The line that says how many earlier phases are left out, or nothing when none are. */
export function hiddenNote(hidden: number): string {
  if (hidden === 0) return '';
  return `${countOf(hidden, 'earlier phase', 'earlier phases')} ${hidden === 1 ? 'needs' : 'need'} a wider window.`;
}

function tail(file: string): string {
  return file.split('/').slice(-2).join('/');
}

function fill(cell: FileCell): string {
  if (cell.edits === 0) return 'var(--line-soft)';
  const n = Math.min(88, 20 + 17 * (cell.edits - 1));
  return `color-mix(in srgb, ${EDIT_BLUE} ${n}%, transparent)`;
}

function note(table: FileTable): string {
  const parts = ['First the files edited again later, then those with most objections.'];
  if (table.rows.length < table.files) parts.push(`The ${table.rows.length} first of ${table.files} files.`);
  if (table.hiddenPhases > 0) parts.push(`${table.hiddenPhases} earlier phases are not shown.`);
  return parts.join(' ');
}

function Objections({ cell, x, y, width }: { cell: FileCell; x: number; y: number; width: number }) {
  if (cell.objections * RING > width - 8) {
    return (
      <text x={x + width - 4} y={y + 14} textAnchor="end" fill="var(--warn)">
        {`×${cell.objections}`}
      </text>
    );
  }
  return (
    <>
      {Array.from({ length: cell.objections }, (_, k) => (
        <circle key={k} cx={x + width - 8 - k * RING} cy={y + 12.5} r={5} fill="none" stroke="var(--warn)" strokeWidth={2.5} />
      ))}
    </>
  );
}

function Cell({ file, phase, cell, x, y, width, onPick }: {
  file: string;
  phase: string;
  cell: FileCell;
  x: number;
  y: number;
  width: number;
  onPick: (runs: TraceEvent[]) => void;
}) {
  const height = ROW - 4;
  if (cell.runs.length === 0) {
    return <rect x={x} y={y} width={width} height={height} fill="var(--line-soft)" opacity={0.35} />;
  }
  const parts = [
    cell.edits > 0 && `edited by ${countOf(cell.edits, 'run', 'runs')}`,
    cell.objections > 0 && countOf(cell.objections, 'objection', 'objections'),
  ].filter(Boolean);
  const tip = `${file}, ${phase}: ${parts.join(', ')}`;
  return (
    <Mark tip={tip} onPick={() => onPick(cell.runs)}>
      <rect x={x} y={y} width={width} height={height} style={{ fill: fill(cell) }} />
      {cell.edits > 0 && (
        <Label
          x={x + 4}
          y={y + height / 2 + 4}
          text={width >= TEXT_MIN ? countOf(cell.edits, 'edit', 'edits') : `${cell.edits}`}
        />
      )}
      <Objections cell={cell} x={x} y={y} width={width} />
    </Mark>
  );
}

function Row({ row, names, cellsX, cellWidth, width, onPick, onFile }: {
  row: FileRow;
  names: string[];
  cellsX: number;
  cellWidth: number;
  width: number;
  onPick: (runs: TraceEvent[]) => void;
  onFile: (file: string) => void;
}) {
  return (
    <g>
      <Mark tip={row.file} onPick={() => onFile(row.file)}>
        <Label x={0} y={18} text={fit(tail(row.file), labelWidth(width), CHAR_PX)} />
      </Mark>
      {row.cells.map((cell, i) => (
        <Cell
          key={names[i]}
          file={row.file}
          phase={names[i]}
          cell={cell}
          x={cellsX + i * (cellWidth + GAP)}
          y={0}
          width={cellWidth}
          onPick={onPick}
        />
      ))}
    </g>
  );
}

/** The files by phase: a row per file, a cell per phase, the files edited again first. */
export function FilesChart({ table, onPick, onFile }: {
  table: FileTable;
  onPick: (runs: TraceEvent[]) => void;
  onFile: (file: string) => void;
}) {
  if (table.rows.length === 0) return null;
  const drawnOf = (width: number) => phasesThatFit(width, table.phases);
  const rowsEnd = 18 + ROW * table.rows.length;
  return (
    <Card wide title="Which files kept coming back?" note={note(table)}>
      <Chart
        label="Files by phase"
        height={(width) => rowsEnd + 4 + (drawnOf(width) < table.phases.length ? 18 : 0)}
      >
        {(width) => {
          const drawn = drawnOf(width);
          const hidden = table.phases.length - drawn;
          const shown = table.phases.slice(table.phases.length - drawn);
          const start = cellsX(width);
          const cellWidth = drawn === 0 ? 0 : (width - start - 4 - (drawn - 1) * GAP) / drawn;
          return (
            <>
              {shown.map((name, i) => (
                <Label key={name} x={start + i * (cellWidth + GAP) + cellWidth / 2} y={12} anchor="middle" text={fitText(name, cellWidth)} />
              ))}
              {hidden > 0 && (
                <Label
                  x={0}
                  y={rowsEnd + 14}
                  tone="dim"
                  text={hiddenNote(hidden)}
                />
              )}
              {table.rows.map((row, r) => (
                <g key={row.file} transform={`translate(0, ${18 + r * ROW})`}>
                  <Row
                    row={{ ...row, cells: row.cells.slice(row.cells.length - drawn) }}
                    names={shown}
                    cellsX={start}
                    cellWidth={cellWidth}
                    width={width}
                    onPick={onPick}
                    onFile={onFile}
                  />
                </g>
              ))}
            </>
          );
        }}
      </Chart>
      <Legend items={[[EDIT_BLUE, 'runs that edited it'], ['var(--warn)', 'one objection']]} />
    </Card>
  );
}
