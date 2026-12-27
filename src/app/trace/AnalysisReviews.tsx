import type { TraceEvent, TracePhase } from '../../core/trace';
import { Bar, Card, Legend, TableToggle } from './chartParts';
import { reviewRounds } from './chartRows';
import { outcomes } from './stats';
import { TONE } from './tones';

const SEVERITY = ['high', 'medium', 'low'] as const;

function verdictOf(e: TraceEvent): string {
  return e.run?.verdict === 'changes' ? 'asked for changes' : 'approved';
}

function ObjectionsCard({ phases }: { phases: TracePhase[] }) {
  const rounds = reviewRounds(phases);
  const totals = rounds.map((r) => SEVERITY.reduce((sum, s) => sum + r.severity[s], 0));
  const max = Math.max(1, ...totals);
  return (
    <Card title="Did the objections go down?" note="Objections in each review, by how serious they are.">
      {rounds.map((r, i) => (
        <Bar
          key={r.name}
          name={r.name}
          max={max}
          label={String(totals[i])}
          parts={SEVERITY.map((s) => ({ value: r.severity[s], color: TONE[s], tip: `${r.name}: ${r.severity[s]} ${s}` }))}
        />
      ))}
      <Legend items={SEVERITY.map((s): [string, string] => [TONE[s], s])} />
      <ul>
        {rounds.flatMap((r) => r.runs.map((e) => <li key={e.id}>{`${r.name} · ${e.run?.agent}: ${verdictOf(e)}`}</li>))}
      </ul>
      <TableToggle>
        <table>
          <thead>
            <tr>
              <th>Review</th>
              <th>Verdicts</th>
              <th>High</th>
              <th>Medium</th>
              <th>Low</th>
            </tr>
          </thead>
          <tbody>
            {rounds.map((r) => (
              <tr key={r.name}>
                <td>{r.name}</td>
                <td>{r.runs.map((e) => `${e.run?.agent}: ${verdictOf(e)}`).join('; ')}</td>
                <td>{r.severity.high}</td>
                <td>{r.severity.medium}</td>
                <td>{r.severity.low}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableToggle>
    </Card>
  );
}

function OutcomeCard({ reviews }: { reviews: TraceEvent[] }) {
  const counts = outcomes(reviews);
  const total = counts.fixed + counts.dropped + counts.postponed + counts.unknown;
  const rows: [string, number][] = [
    ['fixed', counts.fixed],
    ['dropped', counts.dropped],
    ['postponed', counts.postponed],
    ['no outcome recorded', counts.unknown],
  ];
  if (total === 0) return null;
  return (
    <Card title="How did the objections end?" note={`Of ${total} ${total === 1 ? 'objection' : 'objections'} in these reviews.`}>
      {rows.map(([label, n]) => (
        <Bar key={label} name={label} max={Math.max(1, total)} label={String(n)} parts={[{ value: n, color: TONE.measure, tip: `${label}: ${n}` }]} />
      ))}
    </Card>
  );
}

/** The Reviews section: the objections of each review, and how they ended. */
export function AnalysisReviews({ phases }: { phases: TracePhase[] }) {
  const reviews = reviewRounds(phases).flatMap((r) => r.runs);
  return (
    <>
      <ObjectionsCard phases={phases} />
      <OutcomeCard reviews={reviews} />
    </>
  );
}
