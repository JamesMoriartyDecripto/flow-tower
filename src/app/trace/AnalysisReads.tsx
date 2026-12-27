import type { TraceEvent, TracePhase } from '../../core/trace';
import { Card } from './chartParts';
import { repeats, rereads } from './runTime';
import { useTrace } from './store';
import { TONE } from './tones';

function ReadsCard({ events }: { events: TraceEvent[] }) {
  const { rows } = rereads(events);
  const found = repeats(events);
  const pick = useTrace((s) => s.pick);
  if (rows.length === 0 && found.extra === 0) return null;
  const longest = Math.max(1, ...rows.map((r) => r.runs));
  return (
    <Card title="What was read again and again?" note="Files read by more than one run. A file that every run reads could be given to it from the start.">
      {rows.map((r) => (
        <div key={r.file} className="bar">
          <span>
            <button className="link" title={r.file} onClick={() => pick(r.events, false)}>
              {r.file.split('/').slice(-2).join('/')}
            </button>
          </span>
          <div className="bar-track">
            <i title={`${r.runs} runs read ${r.file} ${r.reads} times`} style={{ width: `${(100 * r.runs) / longest}%`, background: TONE.read }} />
          </div>
          <span>{`${r.runs} runs`}</span>
        </div>
      ))}
      {found.extra > 0 && (
        <p className="dim">{`${found.extra} of ${found.total} tool calls repeated one already made in the same run.`}</p>
      )}
    </Card>
  );
}

/** The Work section's reads: the files that several runs read, and the tool calls repeated within a run. */
export function AnalysisReads({ phases }: { phases: TracePhase[] }) {
  return <ReadsCard events={phases.flatMap((p) => p.events)} />;
}
