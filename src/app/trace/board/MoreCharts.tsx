import type { TraceEvent } from '../../../core/trace';
import { well, wrong, type Point } from '../causes';
import { Bar, Card, Legend } from '../chartParts';
import { repeats, rereads, runTimes } from '../runTime';
import { TONE } from '../tones';
import { duration } from '../time';
import { countOf } from '../words';
import { checkCounts } from '../workRows';

const IDLE = 'var(--line)';
const WENT = { mark: '✓', color: TONE.check };
const WRONG = { mark: '✕', color: TONE.fail };

interface MoreChartsProps {
  events: TraceEvent[];
  onPick: (events: TraceEvent[]) => void;
  print?: boolean;
}

function TimeCard({ events }: { events: TraceEvent[] }) {
  const { rows, leftOut } = runTimes(events);
  if (rows.length === 0) return null;
  const longest = Math.max(1, ...rows.map((r) => r.total));
  return (
    <Card title="Where did the time of the runs go?" note="Each agent's runs, against the longest agent.">
      {rows.map((r) => (
        <Bar
          key={r.agent}
          name={r.agent}
          max={longest}
          parts={[
            { value: r.model, color: TONE.read, tip: `${r.agent}: a model for ${duration(r.model)}` },
            { value: r.tools, color: TONE.edit, tip: `${r.agent}: tools for ${duration(r.tools)}` },
            { value: r.other, color: IDLE, tip: `${r.agent}: neither for ${duration(r.other)}` },
          ]}
          label={duration(r.total)}
        />
      ))}
      <Legend
        items={[
          [TONE.read, 'a model'],
          [TONE.edit, 'tools'],
          [IDLE, 'neither'],
        ]}
      />
      {leftOut > 0 && <p className="dim">{`${countOf(leftOut, 'run has', 'runs have')} no recorded times inside and ${leftOut === 1 ? 'is' : 'are'} left out.`}</p>}
    </Card>
  );
}

function ReadsCard({ events, onPick }: MoreChartsProps) {
  const { rows } = rereads(events);
  const found = repeats(events);
  if (rows.length === 0 && found.extra === 0) return null;
  const longest = Math.max(1, ...rows.map((r) => r.runs));
  return (
    <Card title="What was read again and again?" note="Files read by more than one run. A file that every run reads could be given to it from the start.">
      {rows.map((r) => (
        <Bar
          key={r.file}
          name={r.file.split('/').slice(-2).join('/')}
          parts={[{ value: r.runs, color: TONE.read, tip: `${r.runs} runs read ${r.file} ${r.reads} times` }]}
          max={longest}
          label={`${r.runs} runs`}
          onPick={() => onPick(events.filter((e) => r.events.includes(e.id)))}
        />
      ))}
      {found.extra > 0 && (
        <p className="dim">{`${found.extra} of ${found.total} tool calls repeated one already made in the same run.`}</p>
      )}
    </Card>
  );
}

function PointList({ points, mark, onPick, print }: { points: Point[]; mark: typeof WENT; onPick: (events: TraceEvent[]) => void; print?: boolean }) {
  if (points.length === 0) return <p>Nothing by these rules.</p>;
  return (
    <ul>
      {points.map((p) => (
        <li key={p.text}>
          {p.events.length > 0 ? (
            <button className="row" onClick={() => onPick(p.events)}>
              <span aria-hidden="true" style={{ color: mark.color }}>
                {mark.mark}
              </span>{' '}
              {p.text} {!print && <span className="show">show</span>}
            </button>
          ) : (
            <p>
              <span aria-hidden="true" style={{ color: mark.color }}>
                {mark.mark}
              </span>{' '}
              {p.text}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

function AnswersCard({ events, onPick, print }: MoreChartsProps) {
  const went = well(events);
  const fell = wrong(events);
  const counts = checkCounts(events);
  const started = counts.first + counts.recovered + counts.failing;
  const note = print ? 'Fixed rules over the data, no model involved.' : 'Fixed rules over the data, no model involved. Click one to select its events.';
  return (
    <Card title="What went well, and what went wrong?" note={note} wide>
      <div className="two-lists">
        <div>
          <h3>Went well</h3>
          <PointList points={went} mark={WENT} onPick={onPick} print={print} />
        </div>
        <div>
          <h3>Went wrong</h3>
          <PointList points={fell} mark={WRONG} onPick={onPick} print={print} />
        </div>
      </div>
      {started > 0 && (
        <p className="dim">{`Checks the runs started: ${counts.first} passed at once, ${counts.recovered} after a fix, ${counts.failing} still fail.`}</p>
      )}
    </Card>
  );
}

/** The cards the board keeps from the folded sections: run times, repeated reads, and what went well or wrong. */
export function MoreCharts({ events, onPick, print }: MoreChartsProps) {
  return (
    <>
      <TimeCard events={events} />
      <ReadsCard events={events} onPick={onPick} />
      <AnswersCard events={events} onPick={onPick} print={print} />
    </>
  );
}
