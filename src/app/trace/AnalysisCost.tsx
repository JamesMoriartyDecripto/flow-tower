import type { TraceEvent, TraceJob, TracePhase } from '../../core/trace';
import { Bar, Card, Legend, dotKey, niceMax } from './chartParts';
import { agentHues, costLegend, modelRows, phaseCosts, runDots } from './costRows';
import { duration, usd } from './time';
import { eventsOf } from './view';
import { costText } from './words';

const W = 460;
const H = 200;
const L = 44;
const R = 8;
const B = 22;
const TOP = 12;
const MS_PER_MINUTE = 6e4;

/** The first tick starts at the axis and the last ends at the right border, so neither is cut off. */
function tickAnchor(k: number): 'start' | 'middle' | 'end' {
  if (k === 0) return 'start';
  return k === 1 ? 'end' : 'middle';
}

interface Props {
  job: TraceJob;
  phases: TracePhase[];
  onOpen: (event: TraceEvent) => void;
}

function unknownNote(count: number): string {
  if (count === 0) return '';
  return ` ${count} ${count === 1 ? 'run has' : 'runs have'} an unknown cost, left out of the bars and dots.`;
}

function minutesLabel(minutes: number): string {
  return `${Number.isInteger(minutes) ? minutes : minutes.toFixed(1)} min`;
}

function Scatter({ events, hues, onOpen }: { events: TraceEvent[]; hues: Map<string, string>; onOpen: (event: TraceEvent) => void }) {
  const dots = runDots(events, hues);
  const maxMinutes = niceMax(Math.max(...dots.map((d) => d.ms / MS_PER_MINUTE)));
  const maxCost = niceMax(Math.max(...dots.map((d) => d.cost)));
  const X = (minutes: number) => L + (minutes / maxMinutes) * (W - L - R);
  const Y = (cost: number) => H - B - (cost / maxCost) * (H - B - TOP);
  return (
    <svg viewBox={`0 0 ${W} ${H}`}>
      {[0, 0.5, 1].map((k) => (
        <g key={k}>
          <line x1={L} x2={W - R} y1={Y(maxCost * k)} y2={Y(maxCost * k)} style={{ stroke: 'var(--line)' }} />
          <text x={L - 6} y={Y(maxCost * k) + 4} textAnchor="end" style={{ fill: 'var(--dim)' }}>
            {usd(maxCost * k)}
          </text>
          <text x={X(maxMinutes * k)} y={H - B + 15} textAnchor={tickAnchor(k)} style={{ fill: 'var(--dim)' }}>
            {minutesLabel(maxMinutes * k)}
          </text>
        </g>
      ))}
      {dots.map((d) => {
        const label = `${d.agent}: ${d.event.title} · ${duration(d.ms)} · ${usd(d.cost)}`;
        return (
          <circle
            key={d.event.id}
            cx={X(d.ms / MS_PER_MINUTE)}
            cy={Y(d.cost)}
            r={5}
            style={{ fill: d.color, stroke: d.event.failed ? 'var(--error)' : 'var(--panel-solid)' }}
            strokeWidth={2}
            tabIndex={0}
            role="button"
            aria-label={label}
            onClick={() => onOpen(d.event)}
            onKeyDown={(k) => dotKey(k.key) && onOpen(d.event)}
          >
            <title>{label}</title>
          </circle>
        );
      })}
    </svg>
  );
}

/** The Cost section: what drove the cost by phase and agent, the cost per model, and which runs were slow or expensive. */
export function AnalysisCost({ job, phases, onOpen }: Props) {
  const hues = agentHues(eventsOf(job));
  const events = phases.flatMap((p) => p.events);
  const unknown = events.filter((e) => e.run !== undefined && e.run.cost === undefined).length;
  const rows = phaseCosts(phases, hues).filter((r) => r.total > 0);
  const longest = Math.max(1e-9, ...rows.map((r) => r.total));
  const legend = costLegend(hues);
  const models = modelRows(events);
  return (
    <>
      <Card title="What drove the cost?" note={`From the recorded costs.${unknownNote(unknown)}`}>
        {rows.map((r) => (
          <Bar key={r.name} name={r.name} max={longest} parts={r.parts} label={costText({ known: r.total, unknown: r.unknown })} />
        ))}
        <Legend items={legend} />
        <h3>By model</h3>
        <div className="scroll-x">
          <table>
            <thead>
              <tr>
                <th>Model</th>
                <th>Runs</th>
                <th>Cost</th>
                <th>Time</th>
                <th>Input cached</th>
              </tr>
            </thead>
            <tbody>
              {models.map((m) => (
                <tr key={m.model}>
                  <td>{m.model}</td>
                  <td>{m.runs}</td>
                  <td>{costText({ known: m.cost, unknown: m.unknown })}</td>
                  <td>{duration(m.time)}</td>
                  <td>{m.cached === undefined ? 'unknown' : `${Math.round(m.cached * 100)}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card
        title="Which runs were slow or expensive?"
        note={`One dot per run. A red ring: it did not finish.${unknownNote(unknown)}`}
      >
        <Scatter events={events} hues={hues} onOpen={onOpen} />
        <Legend items={legend} />
      </Card>
    </>
  );
}
