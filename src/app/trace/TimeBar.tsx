import { useState } from 'react';
import type { TraceJob } from '../../core/trace';
import type { TraceJobSummary } from '../../server/trace-db.ts';
import { Lanes } from './Lanes';
import { axisOf } from './selectors';
import { useTrace } from './store';
import { clock } from './time';
import { eventsOf, isProblem, phaseSpans } from './view';

const pct = (share: number) => `${share * 100}%`;

function jobLabel(job: TraceJobSummary): string {
  return [job.source, job.project, job.job].filter(Boolean).join(' / ');
}

function Overview({ job }: { job: TraceJob }) {
  const { compress, range, showPhase } = useTrace();
  const time = axisOf(job, compress);
  return (
    <>
      <div className="trace-dates">
        {clock(time.t(range[0]))} – {clock(time.t(range[1]))}
      </div>
      <div className="overview">
        {phaseSpans(job, time).map((span) => (
          <button
            key={span.index}
            className="ph"
            title={span.name}
            style={{ left: pct(span.from), width: pct(span.to - span.from) }}
            onClick={(e) => showPhase(span.index, e.shiftKey)}
          >
            {span.name}
          </button>
        ))}
        {eventsOf(job)
          .filter(isProblem)
          .map((e) => (
            <i key={e.id} className="mark" style={{ left: pct(time.x(e.start)) }} />
          ))}
        <div className="win" style={{ left: pct(range[0]), width: pct(range[1] - range[0]) }} />
      </div>
    </>
  );
}

/** The time bar: the job picker, the visible dates, the phase overview, then the lanes. */
export function TimeBar() {
  const { job, jobs, open } = useTrace();
  const [chosen, setChosen] = useState(0);
  return (
    <section className="trace-time" aria-label="Time bar">
      {jobs.length > 1 && (
        <select
          aria-label="Job"
          value={chosen}
          onChange={(e) => {
            const index = Number(e.target.value);
            setChosen(index);
            open(jobs[index]);
          }}
        >
          {jobs.map((j, index) => (
            <option key={index} value={index}>
              {jobLabel(j)}
            </option>
          ))}
        </select>
      )}
      {job && (
        <>
          <Overview job={job} />
          <Lanes />
        </>
      )}
    </section>
  );
}
