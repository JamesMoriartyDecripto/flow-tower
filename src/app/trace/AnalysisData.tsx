import { useMemo, useState } from 'react';
import type { TraceEvent, TracePhase } from '../../core/trace';
import { download } from './save';
import { COLUMNS, dataRows, filterRows, sortRows, toCsv, type Column, type Level, type Row } from './dataRows';

const PAGE = 100;

interface Props {
  name: string;
  events: TraceEvent[];
  phases: TracePhase[];
  onOpen: (event: TraceEvent) => void;
}

function fileName(name: string, level: Level): string {
  return `${name.replace(/[^a-zA-Z0-9]+/g, '-')}-${level}.csv`;
}

/** Every event, or every call and tool of the runs, as a table to sort, filter and download. */
export function AnalysisData({ name, events, phases, onOpen }: Props) {
  const [level, setLevel] = useState<Level>('events');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ column: Column; down: boolean } | undefined>();
  const [limit, setLimit] = useState(PAGE);
  const all = useMemo(() => dataRows(events, level, phases), [events, level, phases]);
  const rows = useMemo(() => {
    const words = query.split(/\s+/).filter(Boolean);
    const shown = filterRows(all, words);
    return sort ? sortRows(shown, sort.column, sort.down) : shown;
  }, [all, query, sort]);

  function pick(column: Column) {
    setLimit(PAGE);
    setSort((s) => ({ column, down: s?.column === column ? !s.down : false }));
  }

  return (
    <div className="data">
      <div className="data-bar">
        <div className="data-levels" role="group" aria-label="Rows">
          <button aria-pressed={level === 'events'} onClick={() => setLevel('events')}>
            Events
          </button>
          <button aria-pressed={level === 'steps'} onClick={() => setLevel('steps')}>
            Calls and tools
          </button>
        </div>
        <input type="search" aria-label="Search the rows" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
        <span className="dim">{`${rows.length} of ${all.length}`}</span>
        <button onClick={() => download(fileName(name, level), toCsv(rows), 'text/csv')}>Download CSV</button>
      </div>
      <div className="data-scroll">
        <table>
          <thead>
            <tr>
              {COLUMNS.map((c) => (
                <th key={c.key} className={c.number ? 'num' : undefined} aria-sort={sort?.column === c.key ? (sort.down ? 'descending' : 'ascending') : undefined}>
                  <button onClick={() => pick(c.key)}>{c.label}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((row, i) => (
              <Line key={i} row={row} onOpen={onOpen} />
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > limit && <button onClick={() => setLimit(limit + PAGE)}>{`Show ${PAGE} more`}</button>}
    </div>
  );
}

function Line({ row, onOpen }: { row: Row; onOpen: (event: TraceEvent) => void }) {
  return (
    <tr onClick={() => onOpen(row.event)}>
      {COLUMNS.map((c) => (
        <td key={c.key} className={c.number ? 'num' : undefined}>
          {row.cells[c.key].text}
        </td>
      ))}
    </tr>
  );
}
