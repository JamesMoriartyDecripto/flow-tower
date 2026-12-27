import { useRef, type KeyboardEvent, type PointerEvent } from 'react';

type Axis = 'x' | 'y';

interface Props {
  /** x: a vertical edge, dragged sideways; y: a horizontal edge, dragged up and down. */
  axis: Axis;
  label: string;
  className: string;
  /** The size the edge controls, in pixels. */
  size: number;
  bounds: readonly [number, number];
  /** 1 when the frame grows as the pointer moves right or down; -1 when it grows the other way. */
  grow: 1 | -1;
  onSize(px: number): void;
  onReset(): void;
}

const STEP = 16;
const ARROWS: Record<Axis, Record<string, number>> = {
  x: { ArrowLeft: -1, ArrowRight: 1 },
  y: { ArrowUp: -1, ArrowDown: 1 },
};

/** A draggable edge between a frame and its neighbour: the arrow keys move it, a double click gives the usual size. */
export function FrameEdge({ axis, label, className, size, bounds, grow, onSize, onReset }: Props) {
  const drag = useRef<{ at: number; size: number } | null>(null);
  const pointer = (e: PointerEvent<HTMLDivElement>) => (axis === 'x' ? e.clientX : e.clientY);
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { at: pointer(e), size };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d) onSize(d.size + grow * (pointer(e) - d.at));
  };
  const onUp = () => {
    drag.current = null;
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const dir = ARROWS[axis][e.key];
    if (dir === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    onSize(size + grow * dir * STEP);
  };
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
      aria-valuenow={Math.round(size)}
      aria-valuemin={Math.round(bounds[0])}
      aria-valuemax={Math.round(bounds[1])}
      className={`frame-edge ${className}`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onDoubleClick={onReset}
      onKeyDown={onKey}
    />
  );
}
