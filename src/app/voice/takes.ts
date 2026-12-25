/** Silence longer than this rolls the mic over to a new recorder, so clips hold little silence (billed per second). */
export const IDLE_CUT_MS = 1500;
/** A new recorder starts this long before the old one is dropped, so a word starting at the cut keeps its first syllable. */
export const OVERLAP_MS = 500;
/** Silence that ends a command, per the Settings pause. */
export const PAUSE_MS = { quick: 600, normal: 900, long: 1400 } as const;
export type VoicePause = keyof typeof PAUSE_MS;

/**
 * What the mic does with its recorders at one tick. `current` is the recorder that holds the most
 * audio; `nextAt` is when the second one (if open) started.
 */
export function idleStep(now: number, currentAt: number, nextAt: number | undefined, speaking: boolean): 'keep' | 'open' | 'swap' | 'drop' {
  if (speaking) return nextAt === undefined ? 'keep' : 'drop';
  if (nextAt === undefined) return now - currentAt > IDLE_CUT_MS ? 'open' : 'keep';
  return now - nextAt >= OVERLAP_MS ? 'swap' : 'keep';
}
