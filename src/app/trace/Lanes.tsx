import { useEffect, useState } from 'react';
import type { TraceEvent } from '../../core/trace';
import { laneRows, placed, ticks } from './barModel';
import { axisOf, shownEvents } from './selectors';
import { useTrace } from './store';
import { clock, duration } from './time';
import { TONE } from './tones';
import { eventsOf, toneOf, toolsOf, trackOf, tracksOf, type Mark } from './view';

const NAME_WIDTH = 122;
const RIGHT_PAD = 6;
const ROW_HEIGHT = 22;
const STRIP_MIN_PX = 46;
const TITLE_MIN_PX = 90;

const pct = (share: number) => `${share * 100}%`;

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
  const { job, compress, range, hidden, event, openEvent, toggleTrack } = useTrace();
  const [boxRef, boxWidth] = useWidth();
  if (!job) return null;

  const time = axisOf(job, compress);
  const bars = shownEvents(job, compress, range, new Set()).flatMap((e) => {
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
  const clipWidth = Math.max(0, boxWidth - NAME_WIDTH - RIGHT_PAD);

  return (
    <div className="lanes" ref={boxRef}>
      <div className="lanes-ruler">
        <span />
        <div className="ruler">
          {ticks(time, range).map((tick) => (
            <span key={tick.t} className="tick" style={{ left: pct(tick.x) }}>
              {clock(tick.t)}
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
              <div key={g.from} className="gap" style={{ left: pct(g.left), width: pct(g.width) }}>
                <span>{duration(g.to - g.from)}</span>
              </div>
            ))}
            {bars
              .filter((b) => trackOf(b.event) === track)
              .map(({ event: e, left, width }) => {
                const px = width * clipWidth;
                const tones = px > STRIP_MIN_PX ? tonesOf(e) : [];
                const classes = ['ev', e.failed ? 'bad' : '', e.id === event ? 'on' : ''].filter(Boolean).join(' ');
                return (
                  <button
                    key={e.id}
                    className={classes}
                    style={{ left: pct(left), width: pct(width), top: (row.get(e) ?? 0) * ROW_HEIGHT + 2 }}
                    aria-label={`${e.title}, ${e.run?.agent ?? e.who}, ${duration(e.end - e.start)}`}
                    onClick={() => openEvent(e.id)}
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
    </div>
  );
}
