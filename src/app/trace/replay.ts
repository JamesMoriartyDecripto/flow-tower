/** Replay crosses the visible range in this long at speed 1. */
export const REPLAY_MS = 30e3;

/**
 * The playhead after `elapsedMs` of replay. It resumes from `head` when that sits inside the range, otherwise
 * starts at the range start, and it never passes the range end.
 */
export function headAfter(head: number, range: [number, number], elapsedMs: number, speed: number): number {
  const [from, to] = range;
  const start = head >= from && head < to ? head : from;
  return Math.min(to, start + (elapsedMs * speed * (to - from)) / REPLAY_MS);
}

export interface ViewFilters {
  range: [number, number];
  hidden: Set<string>;
  picked: Set<string>;
  query: string;
}

const percent = (share: number) => `${Math.round(share * 100)}%`;

/** The filters that narrow the view, each named in order; empty when the whole job is on screen. */
export function filtersText({ range, hidden, picked, query }: ViewFilters): string[] {
  const names: string[] = [];
  if (range[0] > 0 || range[1] < 1) names.push(`time ${percent(range[0])}–${percent(range[1])}`);
  if (hidden.size > 0) names.push(`hidden lanes: ${[...hidden].join(', ')}`);
  if (picked.size > 0) names.push(`${picked.size} picked events`);
  if (query) names.push(`search "${query}"`);
  return names;
}
