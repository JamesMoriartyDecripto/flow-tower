import type { TraceJobSummary } from '../../server/trace-db';
import { Card, TableToggle } from './chartParts';
import { jobLabel } from './words';
import type { Trend } from './trend';

function Chart({ trend, now, onJob }: { trend: Trend; now: TraceJobSummary; onJob: (job: TraceJobSummary) => void }) {
  const { points, text } = trend;
  const top = Math.max(1e-9, ...points.map((p) => p.value));
  const x = (i: number) => (100 * i) / Math.max(points.length - 1, 1);
  const y = (value: number) => 100 - (100 * value) / top;
  const first = points[0]?.job.start;
  const last = points[points.length - 1]?.job.start;
  return (
    <Card title={trend.name}>
      <div className="trend">
        <svg className="trend-line" viewBox="0 0 100 100" preserveAspectRatio="none">
          <polyline points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} />
        </svg>
        {points.map(({ job, value }, i) => {
          const mine = job === now;
          return (
            <button
              key={i}
              type="button"
              className={mine ? 'trend-dot this' : 'trend-dot'}
              style={{ left: `${x(i)}%`, bottom: `${(100 * value) / top}%` }}
              title={mine ? undefined : `${jobLabel(job)}: ${text(value)}`}
              onClick={() => onJob(job)}
            >
              {mine && <span className="trend-label">{text(value)}</span>}
            </button>
          );
        })}
      </div>
      <div className="trend-dates dim">
        <span>{first === undefined ? '' : new Date(first).toLocaleDateString()}</span>
        <span>{last === undefined ? '' : new Date(last).toLocaleDateString()}</span>
      </div>
      <TableToggle>
        <table>
          <tbody>
            {points.map(({ job, value }, i) => (
              <tr key={i}>
                <td>{jobLabel(job)}</td>
                <td>{text(value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableToggle>
    </Card>
  );
}

/** The trend of the last jobs of this tower, one small chart per figure, each from 0. */
export function AnalysisTrend({ rows, now, onJob }: { rows: Trend[]; now: TraceJobSummary; onJob: (job: TraceJobSummary) => void }) {
  return (
    <div className="trend-group">
      <p className="dim">{`The last ${rows[0]?.jobs ?? 0} jobs of this tower. They differ in size: compare those that look alike.`}</p>
      <div className="trend-cards">
        {rows.map((trend) => (
          <Chart key={trend.name} trend={trend} now={now} onJob={onJob} />
        ))}
      </div>
    </div>
  );
}
