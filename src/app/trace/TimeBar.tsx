import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { TraceJob } from '../../core/trace';
import type { TraceJobSummary } from '../../server/trace-db.ts';
import { BarControls } from './BarControls';
import { movedRange, type Side } from './barDrag';
import type { Visible } from './barModel';
import { Lanes } from './Lanes';
import { axisOf } from './selectors';
import { useTrace } from './store';
import { clock } from './time';
import { eventsOf, isProblem, phaseSpans } from './view';

const pct = (share: number) => `${share * 100}%`;

function jobLabel(job: TraceJobSummary): string {
  return [job.source, job.project, job.job].filter(Boolean).join(' / ');
}

interface Drag {
  side: Side;
  x: number;
  range: Visible;
  moved: boolean;
}

const KEY_STEP = 0.01;

function Overview({ job }: { job: TraceJob }) {
  const { compress, range, showPhase, setRange } = useTrace();
  const time = axisOf(job, compress);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const share = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    return rect ? (clientX - rect.left) / rect.width : 0;
  };
  const onDown = (side: Side) => (e: PointerEvent<HTMLElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { side, x: share(e.clientX), range, moved: false };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const delta = share(e.clientX) - d.x;
    d.moved ||= Math.abs(delta) > 0.002;
    if (d.moved) setRange(movedRange(d.range, d.side, delta));
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved || d.side !== 'window') return;
    // A plain click on the window reaches the phase under it.
    const phase = document.elementsFromPoint(e.clientX, e.clientY).find((n) => n.classList.contains('ph'));
    phase?.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: e.shiftKey }));
  };
  const onKey = (side: Side) => (e: KeyboardEvent<HTMLElement>) => {
    const delta = { ArrowLeft: -KEY_STEP, ArrowRight: KEY_STEP }[e.key];
    if (delta === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    setRange(movedRange(range, side, delta));
  };
  return (
    <>
      <div className="trace-dates">
        {clock(time.t(range[0]))} – {clock(time.t(range[1]))}
      </div>
      <div
        className="overview"
        ref={box}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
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
        <div
          className="win"
          style={{ left: pct(range[0]), width: pct(range[1] - range[0]) }}
          onPointerDown={onDown('window')}
        />
        <button
          className="grip start"
          aria-label="Start of the visible range"
          style={{ left: pct(range[0]) }}
          onPointerDown={onDown('start')}
          onKeyDown={onKey('start')}
        />
        <button
          className="grip end"
          aria-label="End of the visible range"
          style={{ left: pct(range[1]) }}
          onPointerDown={onDown('end')}
          onKeyDown={onKey('end')}
        />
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
          <BarControls job={job} />
          <Overview job={job} />
          <Lanes />
        </>
      )}
    </section>
  );
}
