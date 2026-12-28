import type { KeyboardEvent, ReactNode } from 'react';
import { dotKey } from '../chartParts';
import { useWidth } from '../useWidth';
import { fit } from '../../exportSvg';
import './board.css';

/** The width of one character of chart text, in px. */
export const CHAR_PX = 6.6;

/** The chart width below which the charts switch to their narrow layout, in px. */
export const NARROW = 560;

/** A chart drawn at the real width of its box, so its text keeps its size; `height` may depend on that width. */
export function Chart({
  label,
  height,
  children,
}: {
  label: string;
  height: number | ((width: number) => number);
  children: (width: number) => ReactNode;
}) {
  const [ref, width] = useWidth(720);
  const h = typeof height === 'function' ? height(width) : height;
  return (
    <div className="chart" ref={ref}>
      <svg role="group" aria-label={label} width={width} height={h}>
        {children(width)}
      </svg>
    </div>
  );
}

export function Mark({ tip, onPick, children }: { tip: string; onPick?: () => void; children: ReactNode }) {
  function onKey(e: KeyboardEvent<SVGGElement>) {
    if (!onPick || !dotKey(e.key)) return;
    e.preventDefault();
    onPick();
  }
  return (
    <g
      className={onPick ? 'mark pick' : 'mark'}
      data-tip={tip}
      tabIndex={0}
      aria-label={tip}
      role={onPick ? 'button' : 'img'}
      onClick={() => onPick?.()}
      onKeyDown={onKey}
    >
      {children}
    </g>
  );
}

export function Label({
  x,
  y,
  text,
  anchor,
  tone = 'ink',
  strong,
}: {
  x: number;
  y: number;
  text: string;
  anchor?: 'start' | 'middle' | 'end';
  tone?: 'ink' | 'dim';
  strong?: boolean;
}) {
  return (
    <text x={x} y={y} textAnchor={anchor} fill={tone === 'dim' ? 'var(--dim)' : 'var(--white)'} fontWeight={strong ? 600 : undefined}>
      {text}
    </text>
  );
}

/** The text cut to fit `px` at 13px type, or nothing when there is too little room for any of it. */
export function fitText(text: string, px: number): string {
  return px < 24 ? '' : fit(text, px, CHAR_PX);
}
