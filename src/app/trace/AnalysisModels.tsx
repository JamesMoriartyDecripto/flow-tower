import type { TraceEvent, TraceJob } from '../../core/trace';
import { Card, niceMax } from './chartParts';
import { agentHues } from './costRows';
import { contextLines, cutAnswers, modelSpeed, type ContextLine, type CutAnswers, type ModelSpeed } from './modelCalls';
import { TONE } from './tones';
import { callTime, countOf, tokens } from './words';
import { eventsOf } from './view';

const OTHER = 'var(--dim)';
const WIDTH = 400;
const HEIGHT = 160;
const FOOT = 18;
const LABEL_ROOM = 90;

interface ModelsProps {
  job: TraceJob;
  events: TraceEvent[];
  onOpen: (event: TraceEvent) => void;
  onPick: (events: TraceEvent[]) => void;
}

/** Whether any of the three model cards has data for these events. */
export function hasModels(events: TraceEvent[]): boolean {
  return modelSpeed(events).length > 0 || cutAnswers(events).length > 0 || contextLines(events).length > 0;
}

function agentOf(event: TraceEvent): string {
  return event.run?.agent ?? '';
}

function durationOrDash(ms: number | undefined): string {
  return ms === undefined ? '–' : callTime(ms);
}

function CutCard({ rows, onPick }: { rows: CutAnswers[]; onPick: (events: TraceEvent[]) => void }) {
  const none = rows.every((r) => r.cut === 0);
  return (
    <Card title="Were answers cut short?" note="A model stops when it reaches its output limit. The rest of the answer is lost.">
      {none ? (
        <p>No answer was cut.</p>
      ) : (
        rows.map((r) => (
          <div key={r.agent} className="bar">
            {r.cut > 0 ? (
              <button className="bar-name" onClick={() => onPick(r.events)}>
                {r.agent}
              </button>
            ) : (
              <span className="bar-name">{r.agent}</span>
            )}
            <div className="bar-track">
              <i title={`${r.agent}: ${r.cut} of ${r.known} cut`} style={{ width: `${(100 * r.cut) / r.known}%`, background: TONE.medium }} />
            </div>
            <span>{`${r.cut} of ${r.known}`}</span>
          </div>
        ))
      )}
    </Card>
  );
}

function SpeedCard({ rows }: { rows: ModelSpeed[] }) {
  return (
    <Card title="How fast was each model?" note="Usual is the middle value. Slow is the call that 9 out of 10 stay under. Tokens a second leaves out very short calls.">
      <table>
        <thead>
          <tr>
            <th>Model</th>
            <th>Calls</th>
            <th>Usual</th>
            <th>Slow</th>
            <th>Tokens a second</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.model}>
              <td>
                {r.model}
                {r.timed < 10 && <span className="dim"> few calls</span>}
              </td>
              <td>{r.calls}</td>
              <td>{durationOrDash(r.usual)}</td>
              <td>{durationOrDash(r.slow)}</td>
              <td>{r.perSecond === undefined ? '–' : String(Math.round(r.perSecond))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function ContextCard({ lines, hues, onOpen }: { lines: ContextLine[]; hues: Map<string, string>; onOpen: (event: TraceEvent) => void }) {
  const max = niceMax(Math.max(...lines.flatMap((l) => l.points)));
  const calls = Math.max(...lines.map((l) => l.points.length));
  const plot = WIDTH - LABEL_ROOM;
  const x = (i: number) => (i / (calls - 1)) * plot;
  const y = (v: number) => HEIGHT - (v / max) * HEIGHT;
  const last = (l: ContextLine) => l.points.at(-1) ?? 0;
  const top = lines.reduce((a, b) => (last(b) > last(a) ? b : a));
  const topAgent = agentOf(top.event);
  const ratio = (last(top) / (top.points[0] ?? 1)).toFixed(1);
  return (
    <Card title="How much did the context grow?" note="Tokens sent at each call of a run. One line for each run with 5 calls or more.">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT + FOOT}`} role="img" aria-label="Tokens sent at each call">
        <line x1={0} y1={0} x2={plot} y2={0} stroke="var(--line)" />
        <line x1={0} y1={HEIGHT} x2={plot} y2={HEIGHT} stroke="var(--line)" />
        <text x={0} y={10} fill="var(--dim)">{tokens(max)}</text>
        <text x={0} y={HEIGHT} fill="var(--dim)">0</text>
        <text x={0} y={HEIGHT + FOOT - 4} fill="var(--dim)">{countOf(1, 'call', 'calls')}</text>
        <text x={plot} y={HEIGHT + FOOT - 4} fill="var(--dim)" textAnchor="end">{countOf(calls, 'call', 'calls')}</text>
        {lines.map((line) => {
          const { event, points } = line;
          const agent = agentOf(event);
          const path = points.map((v, i) => `${x(i)},${y(v)}`).join(' ');
          const hot = event === top.event;
          return (
            <g key={event.id}>
              <polyline
                points={path}
                fill="none"
                stroke={hot ? (hues.get(agent) ?? OTHER) : OTHER}
                strokeWidth={1.5}
                strokeOpacity={hot ? 1 : 0.45}
              />
              <polyline className="context-hit" points={path} fill="none" stroke="transparent" strokeWidth={10} onClick={() => onOpen(event)}>
                <title>{`${agent}: ${tokens(last(line))} tokens at the last call`}</title>
              </polyline>
            </g>
          );
        })}
        <text x={plot + 6} y={y(last(top)) + 4} fill={hues.get(topAgent) ?? OTHER}>
          {`${topAgent} ${tokens(last(top))}`}
        </text>
      </svg>
      <p>{`The largest reached ${tokens(last(top))} tokens, ${ratio} times its first call.`}</p>
    </Card>
  );
}

/** The model cards: answers cut short, speed by model, and how the context grew; each left out when it has no data. */
export function AnalysisModels({ job, events, onOpen, onPick }: ModelsProps) {
  const speed = modelSpeed(events);
  const cut = cutAnswers(events);
  const lines = contextLines(events);
  const hues = agentHues(eventsOf(job));
  return (
    <>
      {cut.length > 0 && <CutCard rows={cut} onPick={onPick} />}
      {speed.length > 0 && <SpeedCard rows={speed} />}
      {lines.length > 0 && <ContextCard lines={lines} hues={hues} onOpen={onOpen} />}
    </>
  );
}
