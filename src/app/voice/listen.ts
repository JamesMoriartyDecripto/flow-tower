import { usePrefs } from '../settings';
import { isEcho, isSpeaking } from './agent';
import type { VoiceAction } from './commands';
import { bargeIn, playedDuring, type Recorded } from './duplex';
import type { Verdict } from './interrupt';
import { isHallucination, otherScript, stripNoise } from './noise';
import { isTourCommand, isTouring, stopTour } from './tour';
import { transcribe as upload, type Transcript } from './transcribe';

/** What listen() needs from the session that recorded the clip (voice.ts builds it per clip). */
export interface ListenDeps {
  live(): boolean;
  interrupting(): boolean;
  settle(verdict: Verdict): void;
  parse(text: string): VoiceAction | undefined;
  cutReply(): void;
  stopped(): void;
  flash(message: string): void;
  hintLanguage(): void;
}

export interface Judged { text: string; out: Transcript; settleAfter?: true }

/**
 * Uploads a clip and judges its text as soon as it is back: noise is dropped, a words-over-reply cut stops the
 * reply here, and what remains is returned for handle(). Never rejects: the caller queues the result.
 */
export async function listen(audio: Blob, format: string, at: Recorded, deps: ListenDeps): Promise<Judged | undefined> {
  try {
    const out = await upload(audio, format);
    if (!deps.live()) return undefined; // stopped while transcribing: the command no longer applies
    const text = stripNoise(out.text);
    // Our own reply caught by the mic, or what Whisper writes for noise ("Grazie.", "Thank you."): dropped
    // before anything handles or journals it.
    if (!text || isEcho(text, at) || isHallucination(text)) { deps.settle('nothing'); return undefined; }
    if (usePrefs.getState().voiceLanguage === 'auto' && otherScript(text)) deps.hintLanguage();
    // Over a reply: the speakers played it, or the reply is speaking while the user talks (with interrupting on).
    if (playedDuring(at, 0) || (isSpeaking() && deps.interrupting())) {
      // A tour command ("avanti", "dettagli") interrupts the narration even though one word is no barge-in:
      // the tour is walked by these words, so they must land mid-sentence. Handled as any transcript after.
      const action = isTouring() ? deps.parse(text) : undefined;
      // The reply stays held until handle() has run the tour command: tourControl() restarts the speech itself.
      if (action && isTourCommand(action)) return { text, out, settleAfter: true };
      // Real words stop the reply; a cough or "ok" does not. A turn still being written has not spoken: it is not cut.
      const kind = bargeIn(text);
      if (kind === 'ignore') { deps.settle('ignore'); return undefined; }
      stopTour();
      if (isSpeaking()) deps.cutReply();
      // "basta" over a tour's narration ends the tour too, not just the reply.
      if (kind === 'stop') {
        deps.stopped();
        deps.settle('real');
        return undefined;
      }
      deps.settle('real');
      return { text, out };
    }
    deps.settle('real');
    return { text, out };
  } catch (err) {
    deps.settle('ignore');
    if (deps.live()) deps.flash((err as Error).message);
    return undefined;
  }
}
