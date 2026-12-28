import type { TraceEvent } from '../../core/trace';
import { nodeRows, type NodeRow } from './nodeRows';
import { TONE } from './tones';
import { costText } from './words';

/** The node layout a tower on screen has: a node is named `layer.node`, as `select` takes it. */
export interface TowerShape {
  layers: { id: string; nodes: { id: string }[] }[];
}

/** Whether `tower` on screen has the node `node` (named `layer.node`). */
export function hasNode(tower: TowerShape | undefined, node: string): boolean {
  return tower?.layers.some((l) => l.nodes.some((n) => `${l.id}.${n.id}` === node)) ?? false;
}

function NodeCell({ row, tower, onNode }: { row: NodeRow; tower: TowerShape | undefined; onNode: (node: string) => void }) {
  const name = row.node ?? row.agent;
  const node = row.node;
  const linked = node !== undefined && hasNode(tower, node);
  return linked ? <button onClick={() => onNode(node)}>{name}</button> : name;
}

function Num({ value, text, label, flag }: { value: number; text: string; label: string; flag?: boolean }) {
  const color = flag && value > 0 ? TONE.medium : value === 0 ? 'var(--dim)' : undefined;
  return <td className="num" data-label={label} style={{ color }}>{text}</td>;
}

interface NodeTableProps {
  events: TraceEvent[];
  tower: TowerShape | undefined;
  onNode: (node: string) => void;
}

/** How each part of the tower did in the events: runs, cost, losses and the objections each raised. */
export function NodeTable({ events, tower, onNode }: NodeTableProps) {
  const rows = nodeRows(events);
  const flagged = rows.some((r) => r.raised > 0);
  return (
    <div className="table-scroll">
      <table aria-label="Parts of the tower">
        <thead>
          <tr>
            <th>Node</th>
            <th>Model</th>
            <th className="num">Runs</th>
            <th className="num">Finished</th>
            <th className="num">Cost</th>
            <th className="num">Lost</th>
            <th className="num">Failed calls</th>
            {flagged && <th className="num">Objections</th>}
            {flagged && <th className="num">Right</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td>
                <NodeCell row={r} tower={tower} onNode={onNode} />
              </td>
              <td data-label="Model">{r.models.join(', ')}</td>
              <td className="num" data-label="Runs">{r.runs}</td>
              <td className="num" data-label="Finished">{r.finished}</td>
              <td className="num" data-label="Cost">{costText(r.cost)}</td>
              <Num value={r.lost.known ?? 0} text={costText(r.lost)} label="Lost" flag />
              <Num value={r.failedTools} text={String(r.failedTools)} label="Failed calls" flag />
              {flagged && <td className="num" data-label="Objections">{r.raised}</td>}
              {flagged && <td className="num" data-label="Right">{r.kept}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
