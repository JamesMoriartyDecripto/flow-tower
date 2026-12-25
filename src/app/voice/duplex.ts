/**
 * Who talks when (#68 follow-up): the agent must not answer its own voice. Laptop speakers leak into the
 * mic and a clip is transcribed ~1 s after it ends, so every decision about a clip uses the time it was
 * RECORDED, compared with when replies were playing, never the time its transcript comes back.
 * Pure (no app imports): unit-tested in tests/voice-duplex.test.ts.
 */
import { plainWords } from './noise';

/** After a reply stops, the room still rings and the recorder lags a little: the tail counts as playback. */
export const TAIL_MS = 700;

/** When the speech in a clip started and when the clip was cut (performance.now()). */
export interface Recorded { from: number; to: number }

/**
 * Spans, oldest first; the last one is open (to = Infinity) while it lasts.
 * - active: a reply is synthesizing or playing (agent.ts isSpeaking). One definition of "the agent is
 *   talking" for the caption, Esc and the half-duplex gate.
 * - audible: a sentence is actually coming out of the speakers. Only a clip over it is an echo risk, and
 *   only it needs the barge-in rule (3+ words or a stop word).
 */
export type Span = 'active' | 'audible';
const spans: Record<Span, { from: number; to: number }[]> = { active: [], audible: [] };

export function playbackOn(at = performance.now(), kind: Span = 'active') {
  const list = spans[kind];
  if (list.at(-1)?.to !== Infinity) list.push({ from: at, to: Infinity });
  while (list.length > 1 && list[0].to + 60_000 < at) list.shift(); // a minute of history is plenty
}

/** Closes the open span of `kind`, or of both kinds. */
export function playbackOff(at = performance.now(), kind?: Span) {
  for (const k of kind ? [kind] : (['active', 'audible'] as const)) {
    const last = spans[k].at(-1);
    if (last?.to === Infinity) last.to = at;
  }
}

/** Was a reply active (or audible) at any moment of this recording, or within `tail` ms after it ended? */
export const playedDuring = (at: Recorded, tail = TAIL_MS, kind: Span = 'active') =>
  spans[kind].some((s) => s.from <= at.to && s.to + tail >= at.from);

/**
 * Half-duplex unless the user turned on "Interrupt by voice": a clip recorded while a reply played is
 * dropped before it is transcribed (no cost, no loop). With headphones, barge-in may keep it.
 */
export const keepClip = (at: Recorded, bargeIn: boolean) => bargeIn || !playedDuring(at);

/** A transcript recorded over our own reply that repeats most of its words: the echo canceller missed it. */
export function isEcho(transcript: string, said: string, at: Recorded) {
  if (!playedDuring(at)) return false;
  const words = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));
  const heard = words(transcript);
  const spoken = words(said);
  if (!heard.size) return false;
  return [...heard].filter((w) => spoken.has(w)).length / heard.size >= 0.6;
}

const STOP_WORDS = [
  'stop', 'basta', 'ferma', 'fermati', 'zitto', 'silenzio', 'aspetta', 'aspetti', 'attendi', 'un attimo', 'un momento',
  'scusa', 'enough', 'quiet', 'shut up', 'wait', 'hold on', 'one moment',
];
const FILLERS = ['no', 'ok', 'pero', 'but'];
const LISTENING_WORDS = [
  'ok', 'okay', 'si', 'mhm', 'mm', 'ah', 'eh', 'uh', 'certo', 'bene', 'va bene', 'capito', 'perfetto', 'yes', 'yeah',
  'right', 'sure', 'grazie', 'thanks',
];

/** Are the words exactly a run of these phrases (a phrase may be several words, repeats allowed)? */
const coveredBy = (words: string[], phrases: string[]): boolean =>
  words.length === 0 ||
  phrases.some((p) => {
    const n = p.split(' ').length;
    return words.slice(0, n).join(' ') === p && coveredBy(words.slice(n), phrases);
  });

/**
 * Barge-in by voice (#518). 'stop': at most 4 words, stop or wait words with "no", "ok", "pero" or "but" beside
 * them. 'ignore': only listening words ("ok", "sì", "grazie"...), so a cough or a nod does not cut the reply.
 * Anything else is 'interrupt', even one word.
 */
export function bargeIn(transcript: string): 'stop' | 'interrupt' | 'ignore' {
  const plain = plainWords(transcript);
  const words = plain.split(' ').filter(Boolean);
  const hasStopWord = STOP_WORDS.some((p) => ` ${plain} `.includes(` ${p} `));
  if (words.length <= 4 && hasStopWord && coveredBy(words, [...STOP_WORDS, ...FILLERS])) return 'stop';
  if (coveredBy(words, LISTENING_WORDS)) return 'ignore';
  return 'interrupt';
}

/** Tests only: forget the playback history. */
export const resetPlayback = () => { spans.active.length = 0; spans.audible.length = 0; };
