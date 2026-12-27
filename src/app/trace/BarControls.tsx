import { useShallow } from 'zustand/react/shallow';
import type { TraceJob } from '../../core/trace';
import type { TraceJobSummary } from '../../server/trace-db.ts';
import { filtersText } from './replay';
import { axisOf } from './selectors';
import { Share } from './Share';
import { useTrace } from './store';
import { clock } from './time';
import { eventsOf, isProblem } from './view';
import { jobLabel } from './words';

const SPEEDS = [1, 2, 4, 0.5];

function isOpen(listed: TraceJobSummary, job: TraceJob | undefined): boolean {
  return (
    job !== undefined &&
    listed.source === job.source &&
    (listed.project ?? null) === (job.project ?? null) &&
    (listed.job ?? null) === (job.job ?? null)
  );
}

/** The one row over the time bar: the job, the controls, then the visible dates and the filters on. */
export function BarControls({ job }: { job?: TraceJob }) {
  const { jobs, opened, open, showOpened, playing, speed, range, compress, hidden, picked, query, atEnd, step, nextProblem, search, showWhole } =
    useTrace(
      useShallow((s) => ({
        jobs: s.jobs,
        opened: s.opened,
        open: s.open,
        showOpened: s.showOpened,
        playing: s.playing,
        speed: s.speed,
        range: s.range,
        compress: s.compress,
        hidden: s.hidden,
        picked: s.picked,
        query: s.query,
        atEnd: s.head === 1,
        step: s.step,
        nextProblem: s.nextProblem,
        search: s.search,
        showWhole: s.showWhole,
      })),
    );
  const listed = jobs.findIndex((j) => isOpen(j, job));
  const openedAt = opened.findIndex((o) => o.job === job);
  const jobValue = listed >= 0 ? `listed:${listed}` : openedAt >= 0 ? `opened:${openedAt}` : '';
  const problems = job ? eventsOf(job).filter(isProblem).length : 0;
  const filters = filtersText({ range, hidden, picked, query });
  const time = job && axisOf(job, compress);
  return (
    <div className="bar-controls">
      {jobs.length + opened.length > 1 && (
        <select
          aria-label="Job"
          value={jobValue}
          onChange={(e) => {
            const [group, index] = e.target.value.split(':');
            if (group === 'opened') showOpened(opened[Number(index)]);
            else open(jobs[Number(index)]);
          }}
        >
          <optgroup label="This machine">
            {jobs.map((j, index) => (
              <option key={`listed:${index}`} value={`listed:${index}`}>
                {jobLabel(j)}
              </option>
            ))}
          </optgroup>
          {opened.length > 0 && (
            <optgroup label="Opened files">
              {opened.map((o, index) => (
                <option key={`opened:${index}`} value={`opened:${index}`}>
                  {jobLabel(o.job)}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      )}
      <button className="btn" onClick={() => useTrace.setState({ playing: !playing })}>
        {playing ? 'Pause' : 'Replay'}
      </button>
      <select aria-label="Speed" value={speed} onChange={(e) => useTrace.setState({ speed: Number(e.target.value) })}>
        {SPEEDS.map((s) => (
          <option key={s} value={s}>
            {s}×
          </option>
        ))}
      </select>
      <button className="btn" aria-label="Previous event" onClick={() => step(-1)}>
        ‹
      </button>
      <button className="btn" aria-label="Next event" onClick={() => step(1)}>
        ›
      </button>
      <button className="btn" onClick={nextProblem}>
        Next problem ({problems})
      </button>
      <button className="btn" disabled={filters.length === 0 && atEnd} onClick={showWhole}>
        Whole job
      </button>
      <Share />
      <input
        type="search"
        aria-label="Search events"
        placeholder="Search events"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <p className="bar-showing">
        {time && `${clock(time.t(range[0]))} – ${clock(time.t(range[1]))} · `}
        Showing: {filters.join('; ') || 'everything'}
      </p>
    </div>
  );
}
