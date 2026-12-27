import type { TracePhase } from '../../core/trace';
import { Bar, Card, Legend, TableToggle } from './chartParts';
import { phaseTimes } from './chartRows';
import { TONE } from './tones';
import { duration } from './time';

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

/** The Time section: where the time went by phase. */
export function AnalysisTime({ phases }: { phases: TracePhase[] }) {
  return <PhaseTimeCard phases={phases} />;
}
