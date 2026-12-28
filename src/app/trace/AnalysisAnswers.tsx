import type { TraceEvent, TraceJob } from '../../core/trace';
import { Card } from './chartParts';
import { well, wrong, type Point } from './causes';
import { judge, openItems, type Judged } from './judge';
import type { Comparison } from './normal';
import { nodeRows, proposals } from './nodeRows';
import { TONE } from './tones';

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

interface AnswersProps {
  job: TraceJob;
  /** The events in the time range in view. */
  events: TraceEvent[];
  /** Whether the range in view is only a part of the job. */
  partial: boolean;
  /** Undefined when the earlier jobs of this tower are not loaded. */
  comparison: Comparison | undefined;
  onPick: (events: TraceEvent[]) => void;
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

export function AnalysisAnswers({ job, events, partial, comparison, onPick }: AnswersProps) {
  const verdict = judge(job);
  const open = openItems(job);
  const went = well(events);
  const fell = wrong(events);
  const fixes = proposals(nodeRows(events));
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
    </section>
  );
}
