import { useState, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { shareOnAxis } from './laneHands';
import { lineAt } from './replay';
import { axisOf } from './selectors';
import { clipSpans, useTrace } from './store';
import { clock } from './time';

const STEPS: Partial<Record<string, number>> = { ArrowLeft: -0.01, ArrowRight: 0.01, PageDown: -0.1, PageUp: 0.1 };

function keyed(key: string, at: number, [a, b]: [number, number]): number | undefined {
  if (key === 'Home') return a;
  if (key === 'End') return b;
  const step = STEPS[key];
  return step === undefined ? undefined : at + step * (b - a);
}

function clipBox(el: Element): DOMRect | undefined {
  return el.closest('.lanes')?.querySelector('.clip')?.getBoundingClientRect();
}

/**
 * The playhead line over the lanes, always drawn while it sits inside the visible range. Its handle on the ruler
 * sets where the replay starts: dragging, the arrow keys and a double click move or clear it.
 */
export function Playhead({ width, offset }: { width: number; offset: number }) {
  const job = useTrace((s) => s.job);
  const head = useTrace((s) => s.head);
  const from = useTrace((s) => s.from);
  const range = useTrace((s) => s.range);
  const line = useTrace((s) => lineAt(s.head, clipSpans(s), s.from));
  const [dragging, setDragging] = useState(false);
  const resume = useRef(false);
  if (!job || !(line >= range[0] && line <= range[1])) return null;

  const time = clock(axisOf(job).t(line));
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    resume.current = useTrace.getState().playing;
    useTrace.setState({ playing: false });
    setDragging(true);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = clipBox(e.currentTarget);
    if (box) useTrace.getState().setHead(shareOnAxis(e.clientX, box, useTrace.getState().range));
  };
  const onUp = () => {
    if (!dragging) return;
    setDragging(false);
    useTrace.setState({ playing: resume.current });
    resume.current = false;
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = keyed(e.key, line, range);
    if (next === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    useTrace.getState().setHead(next);
  };

  return (
    <div
      className={head === undefined && from === undefined ? 'playhead idle' : 'playhead'}
      style={{ left: offset + ((line - range[0]) / (range[1] - range[0])) * width }}
    >
      <div
        className="playhead-handle"
        role="slider"
        tabIndex={0}
        aria-label="Start of the replay"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(line * 100)}
        aria-valuetext={time}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
        onDoubleClick={() => useTrace.getState().clearHead()}
      >
        {dragging && <span className="playhead-time">{time}</span>}
      </div>
    </div>
  );
}
