/** Silence longer than this rolls the mic over to a new recorder, so clips hold little silence (billed per second). */
export const IDLE_CUT_MS = 1500;
/** A new recorder starts this long before the old one is dropped, so a word starting at the cut keeps its first syllable. */
export const OVERLAP_MS = 500;
/** Silence that ends a command, per the Settings pause. */
export const PAUSE_MS = { quick: 600, normal: 900, long: 1400 } as const;
export type VoicePause = keyof typeof PAUSE_MS;
/** Loud ticks needed within the last ONSET_WINDOW to call it voice: 160 ms of it in 240 ms, while a click or a key press is shorter. */
export const ONSET_TICKS = 4;
export const ONSET_WINDOW = 6;
/** A speech shorter than this is a click or a cough, not a command. */
export const MIN_SPEECH_MS = 200;
/** Silence after which the speech so far is copied out early, so the text can be ready when the pause ends. */
export const EARLY_MS = 300;

/** `recent` holds one flag per tick, oldest first: true when that tick was loud. */
export function onset(recent: boolean[]): boolean {
  return recent.slice(-ONSET_WINDOW).filter(Boolean).length >= ONSET_TICKS;
}

/**
 * What the mic does with its recorders at one tick. `current` is the recorder that holds the most
 * audio; `nextAt` is when the second one (if open) started.
 */
export function idleStep(now: number, currentAt: number, nextAt: number | undefined, speaking: boolean): 'keep' | 'open' | 'swap' | 'drop' {
  if (speaking) return nextAt === undefined ? 'keep' : 'drop';
  if (nextAt === undefined) return now - currentAt > IDLE_CUT_MS ? 'open' : 'keep';
  return now - nextAt >= OVERLAP_MS ? 'swap' : 'keep';
}

/**
 * What the mic does with its early copy at one tick. `sent` is whether a copy is out and the user has
 * not gone on since; `start` and `lastLoud` bound the speech so far.
 */
export function earlyStep(now: number, speaking: boolean, start: number, lastLoud: number, loud: boolean, sent: boolean): 'send' | 'drop' | 'keep' {
  if (sent) return loud ? 'drop' : 'keep';
  return speaking && now - lastLoud > EARLY_MS && lastLoud - start >= MIN_SPEECH_MS ? 'send' : 'keep';
}
