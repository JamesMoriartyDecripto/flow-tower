import type { TraceEvent, TraceJob } from '../../core/trace';
import { Card } from './chartParts';
import { well, wrong, type Point } from './causes';
import { judge, openItems, type Judged } from './judge';
import type { Comparison } from './normal';
import { nodeRows, proposals, type NodeRow } from './nodeRows';
import { TONE } from './tones';
import { usd } from './time';
import { costText } from './words';

const MIN_EARLIER = 3;

interface PointMark {
  mark: string;
  color: string;
}

const ANSWER: Record<Judged['answer'], { word: string; mark: string; color: string }> = {
  yes: { word: 'Yes', mark: '✓', color: TONE.check },
  'not yet': { word: 'Not yet', mark: '…', color: TONE.medium },
  no: { word: 'No', mark: '✕', color: TONE.fail },
  'not recorded': { word: 'Not recorded', mark: '?', color: 'var(--dim)' },
};

const WENT: PointMark = { mark: '✓', color: TONE.check };
const WRONG: PointMark = { mark: '✕', color: TONE.fail };
const TO_DO: PointMark = { mark: '→', color: TONE.edit };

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

function Mark({ mark, color }: PointMark) {
  return (
    <span aria-hidden="true" style={{ color }}>
      {mark}
    </span>
  );
}

function Pick({ text, events, onPick, point }: { text: string; events: TraceEvent[]; onPick: (events: TraceEvent[]) => void; point: PointMark }) {
  return events.length > 0 ? (
    <button className="row" onClick={() => onPick(events)}>
      <Mark {...point} /> {text} <span className="show">show</span>
    </button>
  ) : (
    <p>
      <Mark {...point} /> {text}
    </p>
  );
}

function PointList({ points, onPick, point }: { points: Point[]; onPick: (events: TraceEvent[]) => void; point: PointMark }) {
  return (
    <ul>
      {points.map((p) => (
        <li key={p.text}>
          <Pick text={p.text} events={p.events} onPick={onPick} point={point} />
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

function Num({ value, text, label, flag }: { value: number; text: string; label: string; flag?: boolean }) {
  const color = flag && value > 0 ? TONE.medium : value === 0 ? 'var(--dim)' : undefined;
  return <td className="num" data-label={label} style={{ color }}>{text}</td>;
}

export function AnalysisAnswers({ job, events, partial, comparison, tower, onPick, onNode }: AnswersProps) {
  const verdict = judge(job);
  const open = openItems(job);
  const went = well(events);
  const fell = wrong(events);
  const rows = nodeRows(events);
  const fixes = proposals(rows);
  const flagged = rows.some((r) => r.raised > 0);
  const answer = ANSWER[verdict.answer];

  return (
    <section aria-label="Answers">
      <h1>Answers</h1>
      <div className="answer-cards">
        <div className="answer-stack">
          <Card title="Did it work?" note={partial ? 'This speaks of the whole job, not only the range in view.' : undefined}>
            <p className="answer" style={{ color: answer.color }}>
              <Mark mark={answer.mark} color={answer.color} /> {answer.word}
            </p>
            <p>{verdict.line}</p>
            {open.length > 0 && (
              <>
                <h3>Still open</h3>
                <PointList points={open} onPick={onPick} point={TO_DO} />
              </>
            )}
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
        <Card title="What went well, and what went wrong?" note="Fixed rules over the data, no model involved. Click one to select its events.">
          <h3>Went well</h3>
          {went.length > 0 ? <PointList points={went} onPick={onPick} point={WENT} /> : <p>Nothing by these rules.</p>}
          <h3>Went wrong</h3>
          {fell.length > 0 ? <PointList points={fell} onPick={onPick} point={WRONG} /> : <p>Nothing by these rules.</p>}
        </Card>
        <Card title="What to improve in the tower?">
          {fixes.length > 0 ? (
            <ul>
              {fixes.map((f) => (
                <li key={f.text}>
                  <Pick text={f.text} events={f.events} onPick={onPick} point={TO_DO} />
                  <p className="dim look">{`Look at ${f.look}.`}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p>Nothing here needs a change, by these rules.</p>
          )}
        </Card>
      </div>
      <Card title="How did each part of the tower do?">
        <div className="table-scroll">
          <table>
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
                  <Num value={r.lost} text={usd(r.lost)} label="Lost" flag />
                  <Num value={r.failedTools} text={String(r.failedTools)} label="Failed calls" flag />
                  {flagged && <td className="num" data-label="Objections">{r.raised}</td>}
                  {flagged && <td className="num" data-label="Right">{r.kept}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </section>
  );
}
