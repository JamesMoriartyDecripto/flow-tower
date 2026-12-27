import type { TracePhase } from '../../core/trace';
import { Bar, Card } from './chartParts';
import { AnalysisReads } from './AnalysisReads';
import { checkCounts, fileTable, topTools, workers, type FileCell } from './workRows';
import { useTrace } from './store';
import { TONE } from './tones';

const CHECK_ROWS = [
  ['first', 'At once', TONE.check],
  ['recovered', 'After a fix', TONE.medium],
  ['failing', 'Still failing', TONE.fail],
] as const;

function cellTitle({ edits, objections }: FileCell): string | undefined {
  const parts: string[] = [];
  if (edits > 0) parts.push(`${edits} ${edits === 1 ? 'run' : 'runs'} edited it`);
  if (objections > 0) parts.push(`${objections} ${objections === 1 ? 'objection names' : 'objections name'} it`);
  return parts.length > 0 ? parts.join(', ') : undefined;
}

function filesNote(shown: number, files: number): string {
  const base = 'Files that runs edited, or that an objection names.';
  return shown < files ? `${base} The ${shown} most touched of ${files} files.` : base;
}

const TINT_STEP = 12;
const TINT_MAX = 45;

function FileCellView({ cell }: { cell: FileCell }) {
  const tint = `color-mix(in srgb, ${TONE.edit} ${Math.min(TINT_MAX, cell.edits * TINT_STEP)}%, transparent)`;
  return (
    <td style={{ background: cell.edits > 0 ? tint : undefined }} title={cellTitle(cell)}>
      {cell.edits > 0 && cell.edits}
      {cell.objections > 0 && <b style={{ color: TONE.edit }}>{`!${cell.objections}`}</b>}
    </td>
  );
}

function FilesCard({ phases }: { phases: TracePhase[] }) {
  const table = fileTable(phases);
  const search = useTrace((s) => s.search);
  if (table.rows.length === 0) return null;
  return (
    <Card title="Which files kept coming back?" note={filesNote(table.rows.length, table.files)}>
      <div className="scroll-x">
        <table className="file-table">
          <thead>
            <tr>
              <th>File</th>
              {table.phases.map((name) => (
                <th key={name} title={`${name}: the runs that edited each file, and the objections that name it`}>
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row) => (
              <tr key={row.file}>
                <th>
                  <button className="link" title={row.file} onClick={() => search(row.file)}>
                    {row.file.split('/').slice(-2).join('/')}
                  </button>
                </th>
                {row.cells.map((c, i) => (
                  <FileCellView key={table.phases[i]} cell={c} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function ToolsCard({ phases }: { phases: TracePhase[] }) {
  const events = phases.flatMap((p) => p.events);
  const who = workers(events);
  const tools = topTools(events);
  if (tools.length === 0) return null;
  return (
    <Card title="Who used which tools?" note="Tool calls and failed calls, by agent and model; then the most used tools.">
      <div className="scroll-x">
        <table>
          <thead>
            <tr>
              <th>Agent and model</th>
              <th>Calls</th>
              <th>Failed</th>
            </tr>
          </thead>
          <tbody>
            {who.map((r) => (
              <tr key={r.who}>
                <td>{r.who}</td>
                <td>{r.calls}</td>
                <td>{r.failed}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table>
          <thead>
            <tr>
              <th>Tool</th>
              <th>Calls</th>
              <th>Failed</th>
            </tr>
          </thead>
          <tbody>
            {tools.map((r) => (
              <tr key={r.name}>
                <td>{r.name}</td>
                <td>{r.calls}</td>
                <td>{r.failed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function ChecksCard({ phases }: { phases: TracePhase[] }) {
  const counts = checkCounts(phases.flatMap((p) => p.events));
  const max = Math.max(1, ...CHECK_ROWS.map(([k]) => counts[k]));
  if (CHECK_ROWS.every(([k]) => counts[k] === 0)) return null;
  return (
    <Card title="Did the checks pass?" note="Only the checks the runs started themselves, counted per run.">
      {CHECK_ROWS.map(([key, label, color]) => (
        <Bar
          key={key}
          name={label}
          max={max}
          label={String(counts[key])}
          parts={[{ value: counts[key], color, tip: `${label}: ${counts[key]} runs` }]}
        />
      ))}
    </Card>
  );
}

/** The Work section: which files recurred, who used which tools, and whether the checks passed. */
export function AnalysisWork({ phases }: { phases: TracePhase[] }) {
  return (
    <>
      <FilesCard phases={phases} />
      <AnalysisReads phases={phases} />
      <ToolsCard phases={phases} />
      <ChecksCard phases={phases} />
    </>
  );
}
