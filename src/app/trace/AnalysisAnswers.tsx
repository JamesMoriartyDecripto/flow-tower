import type { TraceEvent, TraceJob } from '../../core/trace';
import { Card } from './chartParts';
import { well, wrong, type Point } from './causes';
import { judge, openItems, type Judged } from './judge';
import type { Comparison } from './normal';
import { nodeRows, proposals, type NodeRow } from './nodeRows';
import { usd } from './time';
import { costText } from './words';

const MIN_EARLIER = 3;

const ANSWER: Record<Judged['answer'], string> = {
  yes: 'Yes',
  'not yet': 'Not yet',
  no: 'No',
  'not recorded': 'Not recorded',
};

/** The node layout a tower on screen has: a node is named `layer.node`, as `select` takes it. */
export interface TowerShape {
  layers: { id: string; nodes: { id: string }[] }[];
}

/** Whether `tower` on screen has the node `node` (named `layer.node`). */
export function hasNode(tower: TowerShape | undefined, node: string): boolean {
  return tower?.layers.some((l) => l.nodes.some((n) => `${l.id}.${n.id}` === node)) ?? false;
}

interface AnswersProps {
  job: TraceJob;
  /** The events in the time range in view. */
  events: TraceEvent[];
  /** Whether the range in view is only a part of the job. */
  partial: boolean;
  /** Undefined when the earlier jobs of this tower are not loaded. */
  comparison: Comparison | undefined;
  tower: TowerShape | undefined;
  onPick: (events: TraceEvent[]) => void;
  onNode: (node: string) => void;
}

function Pick({ text, events, onPick }: { text: string; events: TraceEvent[]; onPick: (events: TraceEvent[]) => void }) {
  return events.length > 0 ? (
    <button className="row" onClick={() => onPick(events)}>
      {text}
    </button>
  ) : (
    <p>{text}</p>
  );
}

function PointList({ points, onPick }: { points: Point[]; onPick: (events: TraceEvent[]) => void }) {
  return (
    <ul>
      {points.map((p) => (
        <li key={p.text}>
          <Pick text={p.text} events={p.events} onPick={onPick} />
        </li>
      ))}
    </ul>
  );
}

function NodeCell({ row, tower, onNode }: { row: NodeRow; tower: TowerShape | undefined; onNode: (node: string) => void }) {
  const name = row.node ?? row.agent;
  const node = row.node;
  const linked = node !== undefined && hasNode(tower, node);
  return linked ? <button onClick={() => onNode(node)}>{name}</button> : name;
}

export function AnalysisAnswers({ job, events, partial, comparison, tower, onPick, onNode }: AnswersProps) {
  const verdict = judge(job);
  const open = openItems(job);
  const went = well(events);
  const fell = wrong(events);
  const rows = nodeRows(events);
  const fixes = proposals(rows);
  const flagged = rows.some((r) => r.raised > 0);

  return (
    <section aria-label="Answers">
      <h1>Answers</h1>
      <div className="cards">
        <Card title="Did it work?" note={partial ? 'This speaks of the whole job, not only the range in view.' : undefined}>
          <p className="answer">{ANSWER[verdict.answer]}</p>
          <p>{verdict.line}</p>
          {open.length > 0 && (
            <>
              <h3>Still open</h3>
              <PointList points={open} onPick={onPick} />
            </>
          )}
        </Card>
        <Card title="What went well, and what went wrong?" note="Fixed rules over the data, no model involved. Click one to select its events.">
          <h3>Went well</h3>
          {went.length > 0 ? <PointList points={went} onPick={onPick} /> : <p>Nothing by these rules.</p>}
          <h3>Went wrong</h3>
          {fell.length > 0 ? <PointList points={fell} onPick={onPick} /> : <p>Nothing by these rules.</p>}
        </Card>
        <Card title="What to improve in the tower?">
          {fixes.length > 0 ? (
            <ul>
              {fixes.map((f) => (
                <li key={f.text}>
                  <Pick text={f.text} events={f.events} onPick={onPick} />
                  <p className="dim">{`Look at ${f.look}.`}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p>Nothing here needs a change, by these rules.</p>
          )}
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Node</th>
                  <th>Model</th>
                  <th>Runs</th>
                  <th>Finished</th>
                  <th>Cost</th>
                  <th>Lost</th>
                  <th>Failed calls</th>
                  {flagged && <th>Objections</th>}
                  {flagged && <th>Right</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key}>
                    <td>
                      <NodeCell row={r} tower={tower} onNode={onNode} />
                    </td>
                    <td>{r.models.join(', ')}</td>
                    <td>{r.runs}</td>
                    <td>{r.finished}</td>
                    <td>{costText(r.cost)}</td>
                    <td>{usd(r.lost)}</td>
                    <td>{r.failedTools}</td>
                    {flagged && <td>{r.raised}</td>}
                    {flagged && <td>{r.kept}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title="Is this normal?">
          {comparison === undefined ? (
            <p>This job was opened from a file, so there are no earlier jobs to compare it with.</p>
          ) : comparison.earlier < MIN_EARLIER ? (
            <p>{`Only ${comparison.earlier} earlier jobs of this tower are recorded: at least ${MIN_EARLIER} are needed to compare.`}</p>
          ) : (
            <>
              <table>
                <thead>
                  <tr>
                    <th>Figure</th>
                    <th>This job</th>
                    <th>Usual</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {comparison.rows.map((r) => (
                    <tr key={r.name}>
                      <td>{r.name}</td>
                      <td>{r.now}</td>
                      <td>{r.usual}</td>
                      <td style={r.word === 'as usual' ? undefined : { color: 'var(--amber)' }}>{r.word}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="dim">{`Usual is the middle value of the ${comparison.earlier} earlier jobs of this tower.`}</p>
            </>
          )}
        </Card>
      </div>
    </section>
  );
}
