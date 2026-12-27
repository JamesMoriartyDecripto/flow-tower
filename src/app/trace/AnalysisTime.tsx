import type { TraceEvent, TracePhase } from '../../core/trace';
import { Bar, Card, Legend, TableToggle } from './chartParts';
import { phaseTimes } from './chartRows';
import { runTimes } from './runTime';
import { TONE } from './tones';
import { duration } from './time';
import { countOf } from './words';

const WORKING = TONE.measure;
const IDLE = 'var(--line)';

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

function RunTimeCard({ events }: { events: TraceEvent[] }) {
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

/** The Time section: where the time went by phase, and by model and tools within the runs. */
export function AnalysisTime({ phases }: { phases: TracePhase[] }) {
  return (
    <>
      <PhaseTimeCard phases={phases} />
      <RunTimeCard events={phases.flatMap((p) => p.events)} />
    </>
  );
}
