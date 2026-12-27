import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { TraceJob } from '../../core/trace';
import './bar.css';
import { BarControls } from './BarControls';
import { movedRange, type Side } from './barDrag';
import type { Visible } from './barModel';
import { FrameToggle } from './Details';
import { useFrames } from './frames';
import { Lanes } from './Lanes';
import { axisOf } from './selectors';
import { useTrace } from './store';
import { eventsOf, isProblem, phaseSpans } from './view';

const pct = (share: number) => `${share * 100}%`;

interface Drag {
  side: Side;
  x: number;
  range: Visible;
  moved: boolean;
}

const KEY_STEP = 0.01;

function Overview({ job }: { job: TraceJob }) {
  const { compress, range, showPhase, setRange } = useTrace(
    useShallow((s) => ({ compress: s.compress, range: s.range, showPhase: s.showPhase, setRange: s.setRange })),
  );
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
      <div className="overview">
        <span />
        <div className="overview-track" ref={box} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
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
      </div>
    </>
  );
}

/** The time bar: the controls row, the phase overview, then the lanes. */
export function TimeBar() {
  const job = useTrace((s) => s.job);
  const shrunk = useFrames((s) => s.shrunk.time);
  if (shrunk) return <FrameToggle frame="time" corner />;
  return (
    <section className="trace-time" aria-label="Time bar">
      <FrameToggle frame="time" />
      <BarControls job={job} />
      {job && (
        <>
          <Overview job={job} />
          <Lanes />
        </>
      )}
    </section>
  );
}
