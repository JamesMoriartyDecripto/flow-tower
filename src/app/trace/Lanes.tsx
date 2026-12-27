import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { TraceEvent } from '../../core/trace';
import { drawnRange, drawnStill, laneRows, layerStyle, leadPx, placed, type Visible } from './barModel';
import { idsIn, pickedWith, shareOnAxis, sweepBox, wheelRange, type Sweep } from './laneHands';
import { uiScale } from '../hud/Tooltip';
import { LaneEvent, pct } from './LaneEvent';
import { Playhead } from './Playhead';
import { Ruler, placedGaps } from './Ruler';
import { axisOf, shownEvents } from './selectors';
import { rangeAsked, useTrace } from './store';
import { eventsOf, tracksOf, trackOf } from './view';

const RIGHT_PAD = 6;
const ROW_HEIGHT = 22;

const NO_HIDDEN = new Set<string>();

/** The width in pixels of the element, kept current as it resizes. */
function useWidth(): [(el: HTMLDivElement | null) => void, number] {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);
  return [setEl, width];
}

/** Writes each `.layer` under `root` at its place in `range`, the layers being drawn over `drawn`. */
function slide(root: HTMLElement | null, drawn: Visible, range: Visible) {
  const { width, x } = layerStyle(drawn, range);
  root?.querySelectorAll<HTMLElement>('.layer').forEach((el) => {
    el.style.width = `${width}%`;
    el.style.transform = `translateX(${x}%)`;
  });
}

/** The ruler and one lane per track over the visible range; the lanes scroll, the names and the ruler stay in sight. */
export function Lanes() {
  const { job, hidden, event, picked, toggleTrack } = useTrace(
    useShallow((s) => ({
      job: s.job,
      hidden: s.hidden,
      event: s.event,
      picked: s.picked,
      toggleTrack: s.toggleTrack,
    })),
  );
  const settled = useTrace((s) => s.settled);
  const [drawn, setDrawn] = useState<Visible>(() => drawnRange(useTrace.getState().range));
  const drawnRef = useRef(drawn);
  const root = useRef<HTMLDivElement>(null);
  const [boxRef, boxWidth] = useWidth();
  const [nameRef, nameWidth] = useWidth();
  const setRoot = useCallback(
    (el: HTMLDivElement | null) => {
      root.current = el;
      boxRef(el);
    },
    [boxRef],
  );
  const [sweep, setSweep] = useState<Sweep | null>(null);
  const scrubbing = useRef(false);
  const onOpen = useCallback((e: TraceEvent, m: MouseEvent<HTMLButtonElement>) => {
    const { picked: now, event, openEvent, pick } = useTrace.getState();
    if (!(m.ctrlKey || m.metaKey || m.shiftKey)) {
      openEvent(e.id);
      return;
    }
    pick(pickedWith(event, now, e.id), false);
  }, []);
  const events = useMemo(() => (job ? eventsOf(job) : []), [job]);
  const lanes = useMemo(() => laneRows(events, tracksOf(events)), [events]);
  const phaseOf = useMemo(
    () => new Map((job?.phases ?? []).flatMap((p) => p.events.map((e) => [e.id, p.name] as const))),
    [job],
  );

  // Not passive, so the wheel can be cancelled and the page never zooms with it.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const clip = el.querySelector('.clip');
      if (!clip) return;
      const overflows = el.scrollHeight > el.clientHeight + 1;
      const next = wheelRange(e, rangeAsked(), clip.getBoundingClientRect(), overflows);
      if (!next) return;
      e.preventDefault();
      useTrace.getState().moveRange(...next);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [job]);

  useLayoutEffect(() => {
    drawnRef.current = drawn;
    slide(root.current, drawn, useTrace.getState().range);
  });
  useEffect(() => setDrawn(drawnRange(useTrace.getState().range)), [settled]);
  useEffect(
    () =>
      useTrace.subscribe((s, prev) => {
        if (s.range === prev.range) return;
        if (drawnStill(drawnRef.current, s.range)) slide(root.current, drawnRef.current, s.range);
        else setDrawn(drawnRange(s.range));
      }),
    [],
  );
  if (!job) return null;

  const cancel = () => {
    scrubbing.current = false;
    setSweep(null);
  };
  const scrub = (clientX: number) => {
    const box = root.current?.querySelector('.clip')?.getBoundingClientRect();
    if (!box) return;
    const { range, setHead } = useTrace.getState();
    setHead(shareOnAxis(clientX, box, range));
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (target?.closest('.lanes-ruler')) {
      scrubbing.current = true;
      scrub(e.clientX);
      return;
    }
    setSweep({ x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, add: e.shiftKey });
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (scrubbing.current) return scrub(e.clientX);
    if (sweep) setSweep({ ...sweep, x1: e.clientX, y1: e.clientY });
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    if (scrubbing.current) {
      scrubbing.current = false;
      return;
    }
    if (!sweep) return;
    setSweep(null);
    const far = Math.hypot(e.clientX - sweep.x0, e.clientY - sweep.y0) > 4;
    useTrace.getState().pick(far ? idsIn(root.current, sweepBox(sweep)) : [], sweep.add);
  };

  const time = axisOf(job);
  const bars = shownEvents(job, drawn, NO_HIDDEN).flatMap((e) => {
    const p = placed(time, drawn, e.start, e.end);
    return p ? [{ event: e, ...p }] : [];
  });
  const gaps = placedGaps(time, drawn);
  const clipWidth = Math.max(0, boxWidth - nameWidth - RIGHT_PAD);
  const settledPx = clipWidth * ((drawn[1] - drawn[0]) / (settled[1] - settled[0]));
  const k = uiScale();
  const lasso = sweep && sweepBox(sweep);

  return (
    <div className="lanes" ref={setRoot} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={cancel}>
      <div className="lanes-ruler">
        <span ref={nameRef} />
        <Ruler job={job} clipWidth={clipWidth} />
      </div>
      {lanes.map(({ track, row, n }) => (
        <div key={track} className={hidden.has(track) ? 'lane off' : 'lane'}>
          <button className="who" aria-pressed={!hidden.has(track)} onClick={(e) => toggleTrack(track, e.shiftKey)}>
            {track}
          </button>
          <div className="clip" style={{ height: n * ROW_HEIGHT }}>
            <div className="layer">
              {gaps.map((g) => (
                <div key={g.from} className="gap" style={{ left: pct(g.left), width: pct(g.width) }} />
              ))}
              {bars
                .filter((b) => trackOf(b.event) === track)
                .map(({ event: e, left, width }) => (
                  <LaneEvent
                    key={e.id}
                    event={e}
                    left={left}
                    width={width}
                    top={(row.get(e) ?? 0) * ROW_HEIGHT + 2}
                    px={width * settledPx}
                    lead={leadPx(left, width, drawn, settled, clipWidth)}
                    on={e.id === event}
                    picked={picked.has(e.id)}
                    phase={phaseOf.get(e.id)}
                    onOpen={onOpen}
                  />
                ))}
            </div>
          </div>
        </div>
      ))}
      <Playhead width={clipWidth} offset={nameWidth} />
      {lasso && (
        <div className="lasso" style={{ left: lasso.left / k, top: lasso.top / k, width: lasso.width / k, height: lasso.height / k }} />
      )}
    </div>
  );
}
