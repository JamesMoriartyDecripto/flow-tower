import type { TraceEvent, TracePhase } from '../../core/trace';
import { Bar, Card, Legend, TableToggle, dotKey, niceMax } from './chartParts';
import { phaseTimes, spendSteps } from './chartRows';
import { TONE } from './tones';
import { clock, duration, usd, type TimeAxis } from './time';

const WORKING = TONE.measure;
const IDLE = 'var(--line)';
const W = 460;
const H = 200;
const L = 44;
const R = 8;
const B = 22;
const TOP = 12;

interface Props {
  phases: TracePhase[];
  time: TimeAxis;
  range: [number, number];
  onOpen: (event: TraceEvent) => void;
}

function PhaseTimeCard({ phases }: { phases: TracePhase[] }) {
  const rows = phaseTimes(phases);
  const longest = Math.max(1, ...rows.map((r) => r.total));
  return (
    <Card title="Where did the time go?" note="Each phase from its first to its last event, against the longest.">
      {rows.map((r) => (
        <Bar
          key={r.name}
          name={r.name}
          max={longest}
          parts={[
            { value: r.working, color: WORKING, tip: `${r.name}: a model working for ${duration(r.working)}` },
            { value: r.total - r.working, color: IDLE, tip: `${r.name}: no model working for ${duration(r.total - r.working)}` },
          ]}
          label={duration(r.total)}
        />
      ))}
      <Legend
        items={[
          [WORKING, 'a model working'],
          [IDLE, 'no model working'],
        ]}
      />
      <TableToggle>
        <table>
          <thead>
            <tr>
              <th>Phase</th>
              <th>Model working</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <td>{r.name}</td>
                <td>{duration(r.working)}</td>
                <td>{duration(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableToggle>
    </Card>
  );
}

function SpendCard({ events, time, range, onOpen }: Omit<Props, 'phases'> & { events: TraceEvent[] }) {
  const steps = spendSteps(events, time, range);
  if (steps.length < 2) return null;
  const max = niceMax(steps[steps.length - 1].total);
  const X = (x: number) => L + x * (W - L - R);
  const Y = (cost: number) => H - B - (cost / max) * (H - B - TOP);
  const line = steps.reduce((d, s) => `${d}H${X(s.x)}V${Y(s.total)}`, `M${L} ${Y(0)}`);
  return (
    <Card
      title="How did the spend grow?"
      note="Running total, on the scale of the time bar. A steep step is an expensive run. A red ring: it did not finish."
    >
      <svg viewBox={`0 0 ${W} ${H}`}>
        {[0, 0.5, 1].map((k) => (
          <g key={k}>
            <line x1={L} x2={W - R} y1={Y(max * k)} y2={Y(max * k)} style={{ stroke: IDLE }} />
            <text x={L - 6} y={Y(max * k) + 4} textAnchor="end" style={{ fill: 'var(--dim)' }}>
              {usd(max * k)}
            </text>
          </g>
        ))}
          <path d={`${line}H${W - R}`} fill="none" style={{ stroke: 'var(--dim)' }} strokeWidth={2} strokeLinejoin="round" />
        <text x={L} y={H - 5} textAnchor="start" style={{ fill: 'var(--dim)' }}>
          {clock(time.t(range[0]))}
        </text>
        <text x={W - R} y={H - 5} textAnchor="end" style={{ fill: 'var(--dim)' }}>
          {clock(time.t(range[1]))}
        </text>
        {steps.map((s) => (
          <circle
            key={s.event.id}
            cx={X(s.x)}
            cy={Y(s.total)}
            r={5}
            style={{ fill: WORKING, stroke: s.event.failed ? TONE.fail : 'var(--panel-solid)' }}
            strokeWidth={2}
            tabIndex={0}
            role="button"
            aria-label={`${clock(s.event.end)} · ${s.event.run?.agent}: ${usd(s.event.run?.cost)}`}
            onClick={() => onOpen(s.event)}
            onKeyDown={(k) => dotKey(k.key) && onOpen(s.event)}
          >
            <title>{`${clock(s.event.end)} · ${s.event.run?.agent}: ${usd(s.event.run?.cost)}, total ${usd(s.total)}`}</title>
          </circle>
        ))}
      </svg>
      <TableToggle>
        <table>
          <thead>
            <tr>
              <th>Run</th>
              <th>Ended</th>
              <th>Cost</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {steps.map((s) => (
              <tr key={s.event.id}>
                <td>{s.event.title}</td>
                <td>{clock(s.event.end)}</td>
                <td>{usd(s.event.run?.cost)}</td>
                <td>{usd(s.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableToggle>
    </Card>
  );
}

/** The Time section: where the time went by phase, and how the spend grew over the range. */
export function AnalysisTime({ phases, time, range, onOpen }: Props) {
  const events = phases.flatMap((p) => p.events);
  return (
    <>
      <PhaseTimeCard phases={phases} />
      <SpendCard events={events} time={time} range={range} onOpen={onOpen} />
    </>
  );
}
