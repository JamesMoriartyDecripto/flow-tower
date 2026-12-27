import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { TraceEvent } from '../../core/trace';
import { clearGaps, laneRows, placed, ticks } from './barModel';
import { idsIn, shareAt, sweepBox, wheelRange, type Sweep } from './laneHands';
import { uiScale } from '../hud/Tooltip';
import { Playhead } from './Playhead';
import { axisOf, shownEvents } from './selectors';
import { useTrace } from './store';
import { clock, duration } from './time';
import { TONE } from './tones';
import { eventsOf, toneOf, toolsOf, trackOf, tracksOf, type Mark } from './view';

const RIGHT_PAD = 6;
const ROW_HEIGHT = 22;
const STRIP_MIN_PX = 46;
const TITLE_MIN_PX = 90;
const TICK_LABEL_PX = 90;
const GAP_LABEL_MIN_PX = 56;

const pct = (share: number) => `${share * 100}%`;
const NO_HIDDEN = new Set<string>();

function tonesOf(event: TraceEvent): Mark[] {
  if (!event.run) return [];
  return event.run.verdict ? event.run.findings.map((f) => f.severity) : toolsOf(event).map(toneOf);
}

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

/** The ruler and one lane per track over the visible range; the lanes scroll, the names and the ruler stay in sight. */
export function Lanes() {
  const { job, compress, range, hidden, event, picked, openEvent, toggleTrack, pick } = useTrace(
    useShallow((s) => ({
      job: s.job,
      compress: s.compress,
      range: s.range,
      hidden: s.hidden,
      event: s.event,
      picked: s.picked,
      openEvent: s.openEvent,
      toggleTrack: s.toggleTrack,
      pick: s.pick,
    })),
  );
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

  // Not passive, so the wheel can be cancelled and the page never zooms with it.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const clip = el.querySelector('.clip');
      if (!clip) return;
      const overflows = el.scrollHeight > el.clientHeight + 1;
      const next = wheelRange(e, useTrace.getState().range, clip.getBoundingClientRect(), overflows);
      if (!next) return;
      e.preventDefault();
      useTrace.getState().setRange(next);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [job]);
  if (!job) return null;

  const togglePick = (id: string) => pick(picked.has(id) ? [...picked].filter((p) => p !== id) : [...picked, id], false);
  const cancel = () => {
    scrubbing.current = false;
    setSweep(null);
  };
  const scrub = (clientX: number) => {
    const box = root.current?.querySelector('.clip')?.getBoundingClientRect();
    if (!box) return;
    const [a, b] = useTrace.getState().range;
    useTrace.setState({ head: a + shareAt(clientX, box) * (b - a) });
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
    pick(far ? idsIn(root.current, sweepBox(sweep)) : [], sweep.add);
  };

  const time = axisOf(job, compress);
  const bars = shownEvents(job, compress, range, NO_HIDDEN).flatMap((e) => {
    const p = placed(time, range, e.start, e.end);
    return p ? [{ event: e, ...p }] : [];
  });
  const gaps = time.gaps.flatMap((g) => {
    const p = placed(time, range, g.from, g.to);
    return p ? [{ ...g, ...p }] : [];
  });
  const lanes = laneRows(
    bars.map((b) => b.event),
    tracksOf(eventsOf(job)),
  );
  const clipWidth = Math.max(0, boxWidth - nameWidth - RIGHT_PAD);
  const k = uiScale();
  const lasso = sweep && sweepBox(sweep);
  const shownTicks = ticks(time, range).filter((tick) => tick.x * clipWidth + TICK_LABEL_PX <= clipWidth);
  const labelled = clearGaps(gaps, shownTicks, clipWidth, TICK_LABEL_PX, GAP_LABEL_MIN_PX);

  return (
    <div className="lanes" ref={setRoot} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={cancel}>
      <div className="lanes-ruler">
        <span ref={nameRef} />
        <div className="ruler">
          {labelled.map((g) => (
            <span key={g.from} className="gap-label" style={{ left: pct(g.left), width: pct(g.width) }}>
              {duration(g.to - g.from)}
            </span>
          ))}
          {shownTicks.map((tick, i) => (
            <span key={tick.t} className="tick" style={{ left: pct(tick.x) }}>
              {clock(tick.t, shownTicks[i - 1]?.t)}
            </span>
          ))}
        </div>
      </div>
      {lanes.map(({ track, row, n }) => (
        <div key={track} className={hidden.has(track) ? 'lane off' : 'lane'}>
          <button className="who" aria-pressed={!hidden.has(track)} onClick={(e) => toggleTrack(track, e.shiftKey)}>
            {track}
          </button>
          <div className="clip" style={{ height: n * ROW_HEIGHT }}>
            {gaps.map((g) => (
              <div key={g.from} className="gap" style={{ left: pct(g.left), width: pct(g.width) }} />
            ))}
            {bars
              .filter((b) => trackOf(b.event) === track)
              .map(({ event: e, left, width }) => {
                const px = width * clipWidth;
                const tones = px > STRIP_MIN_PX ? tonesOf(e) : [];
                const classes = ['ev', e.failed ? 'bad' : '', e.id === event ? 'on' : '', picked.has(e.id) ? 'picked' : '']
                  .filter(Boolean)
                  .join(' ');
                return (
                  <button
                    key={e.id}
                    className={classes}
                    data-id={e.id}
                    style={{ left: pct(left), width: pct(width), top: (row.get(e) ?? 0) * ROW_HEIGHT + 2 }}
                    aria-label={`${e.title}, ${e.run?.agent ?? e.who}, ${duration(e.end - e.start)}`}
                    onClick={(m) => (m.ctrlKey || m.metaKey || m.shiftKey ? togglePick(e.id) : openEvent(e.id))}
                  >
                    {tones.length > 0 && (
                      <span className="strip">
                        {tones.map((mark, i) => (
                          <i key={i} style={{ background: TONE[mark] }} />
                        ))}
                      </span>
                    )}
                    {px > TITLE_MIN_PX && <span className="ev-title">{e.title}</span>}
                  </button>
                );
              })}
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
