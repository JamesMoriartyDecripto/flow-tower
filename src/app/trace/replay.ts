/** Replay crosses the visible range in this long at speed 1. */
export const REPLAY_MS = 30e3;

export type Span = [number, number];

function spanIndexHolding(spans: Span[], x: number): number {
  return spans.findIndex(([a, b]) => x >= a && x < b);
}

function firstStart(spans: Span[]): number {
  return spans[0]?.[0] ?? 0;
}

function entryOf(spans: Span[], head: number | undefined, from: number | undefined): [number, number] {
  const atHead = head === undefined ? -1 : spanIndexHolding(spans, head);
  if (head !== undefined && atHead >= 0) return [atHead, head];
  if (from !== undefined) {
    const atFrom = spanIndexHolding(spans, from);
    if (atFrom >= 0) return [atFrom, from];
  }
  return [0, firstStart(spans)];
}

/**
 * The playhead after `elapsedMs` of replay across `spans`. It moves through the spans only, jumping from the end of
 * one to the start of the next, and never passes the end of the last. It starts from `head` when a span holds it,
 * otherwise from `from` when a span holds it, otherwise from the first span's start.
 */
export function headAfter(
  head: number | undefined,
  spans: Span[],
  elapsedMs: number,
  speed: number,
  { ms = REPLAY_MS, from }: { ms?: number; from?: number } = {},
): number {
  const total = spans.reduce((sum, [a, b]) => sum + (b - a), 0);
  let left = (Math.max(elapsedMs, 0) * speed * total) / ms;
  let [index, at] = entryOf(spans, head, from);
  while (index < spans.length) {
    const room = spans[index][1] - at;
    if (left < room) return at + left;
    left -= room;
    index += 1;
    at = spans[index]?.[0] ?? at;
  }
  return spans.at(-1)?.[1] ?? head ?? firstStart(spans);
}

/** Where the line stands: the head when it is set, else `from` when set, else the first span's start. */
export function lineAt(head: number | undefined, spans: Span[], from: number | undefined): number {
  return head ?? from ?? firstStart(spans);
}

export interface ViewFilters {
  range: [number, number];
  hidden: Set<string>;
  picked: Set<string>;
  query: string;
}

/** The replay button's text when it is not playing: what a press plays. */
export function replayLabel(count: number, phase: boolean): string {
  if (count === 1) return 'Replay event';
  if (count > 1) return `Replay ${count} events`;
  return phase ? 'Replay phase' : 'Replay';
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
