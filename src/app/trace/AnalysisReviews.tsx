import { Fragment } from 'react';
import type { TraceEvent, TraceFinding, TracePhase } from '../../core/trace';
import { Bar, Card, Legend, TableToggle } from './chartParts';
import { decisionsByAgent, objectionGrid, OUTCOMES, reviewRounds, type ObjectionGrid, type Outcome } from './chartRows';
import { TONE } from './tones';

const SEVERITY = ['high', 'medium', 'low'] as const;
const FEW = 10;
const OUTCOME_LABEL: Record<Outcome, string> = {
  fixed: 'fixed',
  dropped: 'dropped',
  postponed: 'postponed',
  unknown: 'no outcome recorded',
};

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

function GridCard({ grid, onPick }: { grid: ObjectionGrid; onPick: (events: TraceEvent[]) => void }) {
  const columns = OUTCOMES.filter((o) => SEVERITY.some((s) => grid[s][o].count > 0));
  const cellMax = Math.max(1, ...SEVERITY.flatMap((s) => OUTCOMES.map((o) => grid[s][o].count)));
  const total = SEVERITY.reduce((sum, s) => sum + OUTCOMES.reduce((acc, o) => acc + grid[s][o].count, 0), 0);
  if (total === 0) return null;
  const rowTotal = (s: TraceFinding['severity']) => OUTCOMES.reduce((acc, o) => acc + grid[s][o].count, 0);
  const columnTotal = (o: Outcome) => SEVERITY.reduce((acc, s) => acc + grid[s][o].count, 0);
  return (
    <Card title="How did the objections end?" note={`Of ${total} ${total === 1 ? 'objection' : 'objections'} in these reviews.`}>
      <table className="file-table">
        <thead>
          <tr>
            <th />
            {columns.map((o) => (
              <th key={o}>{OUTCOME_LABEL[o]}</th>
            ))}
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {SEVERITY.map((s) => (
            <tr key={s}>
              <th>{s}</th>
              {columns.map((o) => {
                const cell = grid[s][o];
                if (cell.count === 0) return <td key={o} className="dim">0</td>;
                const share = Math.round(20 + (60 * cell.count) / cellMax);
                return (
                  <td key={o}>
                    <button
                      className="objection-cell"
                      style={{ background: `color-mix(in srgb, var(--orange) ${share}%, transparent)` }}
                      title={`${s}, ${OUTCOME_LABEL[o]}: ${cell.count}`}
                      onClick={() => onPick(cell.runs)}
                    >
                      {cell.count}
                    </button>
                  </td>
                );
              })}
              <td>{rowTotal(s)}</td>
            </tr>
          ))}
          <tr>
            <th>Total</th>
            {columns.map((o) => (
              <td key={o}>{columnTotal(o)}</td>
            ))}
            <td>{total}</td>
          </tr>
        </tbody>
      </table>
    </Card>
  );
}

function WhoCard({ reviews }: { reviews: TraceEvent[] }) {
  const agents = decisionsByAgent(reviews);
  return (
    <Card title="Who was right?" note="Of the decided objections of each agent, how many were fixed.">
      {agents.map((a) => (
        <Fragment key={a.agent}>
          <Bar
            name={a.agent}
            max={Math.max(1, a.decided)}
            label={`${a.fixed} of ${a.decided}`}
            parts={[{ value: a.fixed, color: TONE.check, tip: `${a.agent}: ${a.fixed} fixed` }]}
          />
          {a.decided < FEW && <p className="dim">few cases</p>}
        </Fragment>
      ))}
    </Card>
  );
}

/** The Reviews section: the objections of each review, and how they ended. */
export function AnalysisReviews({ phases, onPick }: { phases: TracePhase[]; onPick: (events: TraceEvent[]) => void }) {
  const reviews = reviewRounds(phases).flatMap((r) => r.runs);
  const grid = objectionGrid(reviews);
  return (
    <>
      <ObjectionsCard phases={phases} />
      <GridCard grid={grid} onPick={onPick} />
      <WhoCard reviews={reviews} />
    </>
  );
}
