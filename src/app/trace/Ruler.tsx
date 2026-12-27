import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { TraceJob } from '../../core/trace';
import { clearGaps, placed, ticks, type Visible } from './barModel';
import { pct } from './LaneEvent';
import { axisOf } from './selectors';
import { clipIds, clipSpans, useTrace } from './store';
import { clock, duration, type TimeAxis } from './time';

const TICK_LABEL_PX = 90;
const GAP_LABEL_MIN_PX = 56;

/** The gaps of the axis that show in the visible part, as shares of it. */
export function placedGaps(time: TimeAxis, range: Visible) {
  return time.gaps.flatMap((g) => {
    const p = placed(time, range, g.from, g.to);
    return p ? [{ ...g, ...p }] : [];
  });
}

/** The labels and ticks of the ruler over the live range; `clipWidth` is the lane's width in pixels. */
export function Ruler({ job, clipWidth }: { job: TraceJob; clipWidth: number }) {
  const range = useTrace((s) => s.range);
  const clip = useTrace(useShallow((s) => clipIds(s)));
  const bands = useMemo(() => (clip.length > 0 ? clipSpans(useTrace.getState()) : []), [clip, range, job]);
  const width = range[1] - range[0];
  const time = axisOf(job);
  const shownTicks = ticks(time, range).filter((tick) => tick.x * clipWidth + TICK_LABEL_PX <= clipWidth);
  const labelled = clearGaps(placedGaps(time, range), shownTicks, clipWidth, TICK_LABEL_PX, GAP_LABEL_MIN_PX);
  return (
    <div className="ruler">
      {bands.map(([a, b]) => (
        <span key={a} className="clip-band" style={{ left: pct((a - range[0]) / width), width: pct((b - a) / width) }} />
      ))}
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
  );
}
