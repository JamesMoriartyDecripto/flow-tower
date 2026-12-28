import type { TraceEvent } from '../../../core/trace';
import type { Lane } from '../barModel';
import type { spendSteps } from '../chartRows';
import { CHAR_PX } from './Chart';

const MARGIN_LEFT = 96;
const NARROW = 560;
const MARGIN_RIGHT = 12;
const LANE_ONE = 32;
export const LANE_ROW = 15;
const LANE_GAP = 14;
export const PHASE_H = 40;
export const MONEY_H = 90;
const SPEND_TOP = 42;
const AXIS_GAP = 16;

export function laneHeight(lane: Lane): number {
  return lane.n === 1 ? LANE_ONE : lane.n * LANE_ROW;
}

export function rowHeight(lane: Lane): number {
  return lane.n === 1 ? LANE_ONE : LANE_ROW;
}

/** Where each lane starts, and the height of the whole chart with its money and time rows. */
export function layoutOf(lanes: Lane[], hasCost: boolean) {
  const tops: number[] = [];
  let y = PHASE_H;
  for (const lane of lanes) {
    tops.push(y);
    y += laneHeight(lane) + LANE_GAP;
  }
  const lanesBottom = y - LANE_GAP;
  const moneyTop = lanesBottom + SPEND_TOP;
  const axisY = (hasCost ? moneyTop + MONEY_H : lanesBottom) + AXIS_GAP;
  return { tops, lanesBottom, moneyTop, axisY, height: axisY + 6 };
}

/** The horizontal frame for a chart `width` pixels wide: where the plot starts, its width, and the place of a share of the axis. */
export function frameOf(width: number) {
  const left = width < NARROW ? 0 : MARGIN_LEFT;
  const plot = width - left - MARGIN_RIGHT;
  const at = (share: number) => left + share * plot;
  return { left, plot, at };
}

/** The last run that ended before `check` began, or undefined when none did. */
export function lastRunBefore(runs: TraceEvent[], check: TraceEvent): TraceEvent | undefined {
  return runs.filter((r) => r.end <= check.start).reduce<TraceEvent | undefined>((best, r) => (!best || r.end > best.end ? r : best), undefined);
}

export type TickLabel = { x: number; text: string; anchor: 'start' | 'middle' | 'end' };

/** Anchors each axis label on its tick, pulled inside the chart at either edge; one that would touch the label before it is left out. */
export function placeTicks(ticks: { x: number; text: string }[], width: number): TickLabel[] {
  const out: TickLabel[] = [];
  let right = -Infinity;
  for (const { x, text } of ticks) {
    const w = text.length * CHAR_PX;
    const anchor = x - w / 2 < 0 ? 'start' : x + w / 2 > width ? 'end' : 'middle';
    const left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    if (left <= right) continue;
    right = left + w;
    out.push({ x, text, anchor });
  }
  return out;
}

/** The money line: a stepped area from zero up to each running total, as points in share units. */
export function spendPoints(steps: ReturnType<typeof spendSteps>): [number, number][] {
  const pts: [number, number][] = [[0, 0]];
  let cur = 0;
  for (const s of steps) {
    pts.push([s.x, cur], [s.x, s.total]);
    cur = s.total;
  }
  pts.push([1, cur]);
  return pts;
}
