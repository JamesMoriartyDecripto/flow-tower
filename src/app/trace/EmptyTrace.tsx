import type { TraceJobSummary } from '../../server/trace-db.ts';
import { emptyTraceText, jobLabel } from './words';

/** The panel Trace and Analysis show in place of a job when no job of the tower on screen is recorded. */
export function EmptyTrace({
  tower,
  unnamed,
  others,
  open,
}: {
  tower: string;
  unnamed: number;
  others: TraceJobSummary[];
  open: (job: TraceJobSummary) => Promise<void>;
}) {
  const text = emptyTraceText(tower, unnamed, others.length);
  return (
    <section className="panel trace-detail">
      <h2>{text.title}</h2>
      <p>{text.line}</p>
      {text.unnamed && <p className="dim">{text.unnamed}</p>}
      {others.length > 0 && (
        <>
          <p>Recorded in other projects:</p>
          {others.map((j, index) => (
            <button key={index} className="btn" onClick={() => open(j)}>
              {jobLabel(j)}
            </button>
          ))}
        </>
      )}
    </section>
  );
}
