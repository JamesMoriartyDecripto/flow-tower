import { isEcho as echoOf, playbackOff, playbackOn, type Recorded } from './duplex';
import { voiceHeaders } from './request';

/**
 * The spoken replies: each sentence of a reply is synthesized and played in order, the echo filter keeps
 * our own voice out of the mic, and wantsAgent decides which requests go to the conversation (turn.ts).
 * The conversation with the model (converse, forget, Turn, TurnEvents) lives in turn.ts.
 */

/**
 * Spoken replies, sentence by sentence: each sentence is synthesized shortly before its turn and played
 * in order through an <audio> element. At most AHEAD sentences are synthesized ahead of the one playing:
 * /speak shares the server's upstream slots (MAX_IN_FLIGHT) with the chat stream, transcription and the
 * journal, and a long reply sent all at once got 429s and lost sentences. While a reply plays the mic
 * ignores what it hears unless "Interrupt by voice" is on (duplex.ts); stopSpeaking() is the barge-in.
 */
interface Sentence {
  text: string;
  blob?: Promise<Blob | undefined>;
  /** A blob already synthesized (the acknowledgement): the player never asks for it again. */
  ready?: Blob;
  /** Called when this sentence actually started playing, never when it was skipped or stopped. */
  onPlay?: () => void;
}
const AHEAD = 2;
let queue: Sentence[] = [];
/** The sentence on the speakers, or held (paused) by holdSpeaking(); moveOn ends it once. */
let playing: { audio: HTMLAudioElement; moveOn: () => void } | undefined;
let held = false;
/** A sentence is being synthesized for playNext(): it is the one that starts next, so resume must not start another. */
let fetching = false;
let abort = new AbortController();
let lastPlayed: string[] = [];
/** Told once when the browser refuses to play (autoplay blocked), until a sentence plays again. */
let blocked: ((message: string) => void) | undefined;
let blockedTold = false;
export const onPlaybackBlocked = (cb: (message: string) => void) => { blocked = cb; };

const deferred = () => {
  let resolve!: (at?: number) => void;
  const promise = new Promise<number | undefined>((r) => { resolve = r; });
  return { promise, resolve };
};
/** When the current reply's first audible sound started (the cached ack counts); undefined if none did. */
let firstPlay = deferred();
/** When the current reply's first REAL sentence started (the ack does not count); undefined if none did. */
let firstAnswer = deferred();

/** A sentence that takes longer than this to synthesize is skipped: a hung /speak must not keep the mic deaf. */
const SPEAK_TIMEOUT_MS = 8000;

/** One sentence to speech. A 429 (the server's slots are busy) is retried once, shortly after; then it is skipped. */
export async function speak(text: string, signal: AbortSignal, timeoutMs = SPEAK_TIMEOUT_MS): Promise<Blob | undefined> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch('/api/voice/speak', {
        method: 'POST', headers: voiceHeaders, body: JSON.stringify({ text }),
        // AbortSignal.any: Chrome 116, Safari 17.4, Firefox 124. Older browsers keep the reply's signal only.
        signal: AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : signal,
      });
      if (r.ok) return await r.blob();
      if (r.status !== 429 || attempt > 0) return undefined;
      await new Promise((done) => setTimeout(done, 500));
      if (signal.aborted) return undefined;
    } catch { return undefined; }
  }
  return undefined;
}

/** Starts synthesis for the next `n` sentences that have none yet; a cached one (the ack) is left alone. */
const prefetch = (signal: AbortSignal, n: number) => {
  for (const s of queue.slice(0, n)) if (!s.ready) s.blob ??= speak(s.text, signal);
};

/** `onPlay` runs when this sentence actually starts playing (a tour lights its node then), never when skipped. */
export function say(sentence: string, onPlay?: () => void) {
  const signal = abort.signal;
  queue.push({ text: sentence, onPlay: () => { firstAnswer.resolve(performance.now()); onPlay?.(); } });
  // One player at a time: set before the first blob arrives, or every sentence would start its own.
  // From here until the queue drains the reply is active: the caption, Esc and the half-duplex gate
  // all go by this one state (isSpeaking), synthesis included.
  if (!draining) { draining = true; playbackOn(); void playNext(signal); } else prefetch(signal, ahead);
}

/** A reply is active: from its first say() until its queue drains or stopSpeaking(). */
let draining = false;
/** Sentences to synthesize ahead: one while waiting for the current sentence's audio, AHEAD once it plays. */
let ahead = 1;

async function playNext(signal: AbortSignal) {
  if (signal.aborted) return; // stopSpeaking() already freed the player: the queue now belongs to the next reply
  if (held) return; // resumeSpeaking() calls this again
  const next = queue.shift();
  // Nothing left: the reply is over. The first-audio/first-answer deferreds stay pending: they belong
  // to the whole turn (reset by newReply()/stopSpeaking()) and resolving them here would lose the ack's
  // start when the queue drains before the first real sentence (#70). firstAudio()/firstAnswerAudio()
  // answer "not spoken" themselves when called with nothing draining.
  if (!next) { draining = false; playing = undefined; playbackOff(); settleDrained(); return; }
  ahead = 1;
  next.blob ??= next.ready ? Promise.resolve(next.ready) : speak(next.text, signal);
  prefetch(signal, ahead);
  fetching = true;
  const blob = await next.blob;
  fetching = false;
  if (signal.aborted) return;
  if (held) { queue.unshift(next); return; } // held while synthesizing: it plays first on resume
  if (!blob) return playNext(signal); // a failed sentence is skipped, not fatal
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  // Ended, failed to decode, or refused by play(): each moves on once (onerror and a rejected play()
  // can both fire). A sentence left "playing" would keep the reply active and the mic deaf.
  let moved = false;
  const moveOn = () => {
    if (moved) return;
    moved = true;
    URL.revokeObjectURL(url);
    playbackOff(performance.now(), 'audible');
    if (playing?.audio === audio) playing = undefined;
    void playNext(signal);
  };
  playing = { audio, moveOn };
  audio.onended = moveOn;
  audio.onerror = moveOn;
  try {
    await audio.play();
    playbackOn(performance.now(), 'audible');
    firstPlay.resolve(performance.now()); // only the first call counts: a promise settles once
    lastPlayed = [...lastPlayed, next.text].slice(-2);
    next.onPlay?.();
    blockedTold = false;
    ahead = AHEAD;
    prefetch(signal, ahead);
    if (held) { audio.pause(); playbackOff(performance.now(), 'audible'); } // held while play() was pending
  } catch (err) {
    if (signal.aborted) { URL.revokeObjectURL(url); return; } // paused by a barge-in before it started
    if (held) return; // paused by holdSpeaking() before it started: resumeSpeaking() plays it
    if ((err as Error).name === 'NotAllowedError') {
      // Autoplay blocked: nothing of this reply will play, so it must not hold the half-duplex gate either.
      if (!blockedTold) blocked?.('The browser blocked the spoken reply: click the page or allow sound for this site.');
      blockedTold = true;
      URL.revokeObjectURL(url);
      stopSpeaking();
      return;
    }
    moveOn(); // a sentence that cannot play is skipped: the next one may
  }
}

/**
 * Resolves with when the current reply started to be heard (performance.now()), or undefined when it
 * was not spoken (voice off, stopped, blocked). Capped, so a turn never waits on it for long.
 */
export function firstAudio(maxMs = 10_000): Promise<number | undefined> {
  if (!draining) firstPlay.resolve(undefined); // nothing queued: already played, or nothing to play
  return Promise.race([firstPlay.promise, new Promise<undefined>((r) => setTimeout(r, maxMs))]);
}

/**
 * Resolves with when the first real sentence of the reply started playing (performance.now()), or
 * undefined when none was spoken. The cached acknowledgement does not count, so the LLM and synthesis
 * latency of the actual answer stays measurable even though the ack broke the silence sooner.
 */
export function firstAnswerAudio(maxMs = 10_000): Promise<number | undefined> {
  if (!draining) firstAnswer.resolve(undefined);
  return Promise.race([firstAnswer.promise, new Promise<undefined>((r) => setTimeout(r, maxMs))]);
}

/** A new reply: the echo filter keeps the sentences that last played until the next one starts. */
export function newReply() {
  const wasHeld = held;
  stopSpeaking();
  held = wasHeld;
}

/**
 * Pauses the reply at once (the user talks over it): the sentence on the speakers stops, nothing else
 * starts, and the reply stays active until resumeSpeaking() or stopSpeaking().
 */
export function holdSpeaking() {
  if (held) return;
  held = true;
  if (!playing) return;
  playing.audio.pause();
  playbackOff(performance.now(), 'audible');
}

/** Ends the hold: the paused sentence goes back 300 ms and plays on; a waiting sentence starts. */
export function resumeSpeaking() {
  if (!held) return;
  held = false;
  if (!playing) { if (!fetching) void playNext(abort.signal); return; }
  const { audio, moveOn } = playing;
  audio.currentTime = Math.max(0, audio.currentTime - 0.3);
  playbackOn(performance.now(), 'audible');
  audio.play().catch(moveOn); // a sentence that cannot resume is skipped, like one that cannot start
}

export function stopSpeaking() {
  firstPlay.resolve(undefined);
  firstPlay = deferred();
  firstAnswer.resolve(undefined);
  firstAnswer = deferred();
  abort.abort();
  abort = new AbortController();
  queue = [];
  draining = false;
  held = false;
  playing?.audio.pause();
  playing = undefined;
  playbackOff();
  settleDrained();
}

/** Callers of drained() waiting for the reply to end; each is resolved once and then forgotten. */
let drainWaiters: (() => void)[] = [];
const settleDrained = () => {
  const waiters = drainWaiters;
  drainWaiters = [];
  for (const done of waiters) done();
};

/**
 * Resolves once nothing is queued or playing: at once when no reply is active, otherwise when the queue
 * drains or stopSpeaking() runs. A tour waits on it before it reports the reply as over.
 */
export function drained(): Promise<void> {
  if (!draining) return Promise.resolve();
  return new Promise((done) => { drainWaiters.push(done); });
}

/** A reply is active (synthesizing or playing): one definition for the caption, Esc and the half-duplex gate. */
export const isSpeaking = () => draining;

/** A transcript of our own reply caught by the mic (echo the canceller missed), judged on when it was recorded. */
export const isEcho = (transcript: string, at: Recorded) => echoOf(transcript, lastPlayed.join(' '), at);

/** Questions and requests about the screen go to the agent; plain navigation stays with the parser. */
export function wantsAgent(text: string) {
  // Verb stems, not whole words: "spiegami", "descrivimi", "raccontami", "riassumi", "explaining".
  return /\?|^\s*(cosa|che|quali|quanti|quante|come|perch|chi|dove|quando|what|which|how|why|who|where|when|is there|are there)\b/i.test(text)
    || /\b(spieg|descriv|raccont|riassum|illustr|dimmi|parlami|elenc|explain|describe|tell me|summar|walk me|list )/i.test(text)
    || /\b(questo|questa|this|file|files|collegat|connected|connection|connessi|flusso|flow|funziona|works|il primo|la prima|il secondo|the first|the second|open it|aprilo|aprila)\b/i.test(text);
}

/**
 * Queues an already synthesized sentence (the acknowledgement, in ack.ts) through the same player as
 * replies, without ever asking /speak again. ack.ts owns the phrases and the cache, so this low-level
 * function is the only way it touches the queue.
 */
export function enqueueReady(text: string, blob: Blob, onPlay?: () => void) {
  const signal = abort.signal;
  queue.push({ text, ready: blob, onPlay });
  if (!draining) { draining = true; playbackOn(); void playNext(signal); } else prefetch(signal, ahead);
}
