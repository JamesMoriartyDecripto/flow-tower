import type { TraceEvent, TracePhase } from '../../core/trace';
import { Card, TableToggle } from './chartParts';
import { reviewRounds } from './chartRows';
import { outcomes } from './stats';

function verdictOf(e: TraceEvent): string {
  return e.run?.verdict === 'changes' ? 'asked for changes' : 'approved';
}

function ConvergeCard({ phases }: { phases: TracePhase[] }) {
  const rounds = reviewRounds(phases);
  return (
    <Card title="Did the reviews converge?" note="Findings per review phase by severity, and each review with its verdict.">
      <ul>
        {rounds.map((r) => (
          <li key={r.name}>
            {`${r.name}: ${r.runs.map((e) => `${e.run?.agent} ${verdictOf(e)}`).join(', ')}. `}
            {`Findings: ${r.severity.high} high, ${r.severity.medium} medium, ${r.severity.low} low.`}
          </li>
        ))}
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
  return (
    <Card title="How did the objections end?" note={`Of ${total} ${total === 1 ? 'objection' : 'objections'} in these reviews.`}>
      <ul>
        {rows.map(([label, n]) => (
          <li key={label}>{`${label}: ${n}`}</li>
        ))}
      </ul>
    </Card>
  );
}

/** The Reviews section: whether the reviews converged, and how their objections ended. */
export function AnalysisReviews({ phases }: { phases: TracePhase[] }) {
  const reviews = reviewRounds(phases).flatMap((r) => r.runs);
  return (
    <>
      <ConvergeCard phases={phases} />
      <OutcomeCard reviews={reviews} />
    </>
  );
}
