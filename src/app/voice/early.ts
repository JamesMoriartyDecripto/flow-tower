import type { Ahead } from './ahead';
import { transcribe, type Transcript } from './transcribe';

/** The early copy of the phrase being spoken (MicEvents.early): at most one, and it is dropped when the user goes on. */
export interface Early {
  start(audio: Blob): void;
  drop(): void;
  /** The transcript of the finished clip: the early copy's when it worked, else an upload of the clip; with the copy's prepared turn. */
  take(audio: Blob): { text: Promise<Transcript>; ahead?: Ahead };
}

/** `prepare` runs when the copy's text arrives, and may prepare a turn for it (#553). */
export function createEarly(prepare: (text: string) => Ahead | undefined): Early {
  let copy: { text: Promise<Transcript>; abort: AbortController; ahead?: Ahead } | undefined;
  const cut = (c: NonNullable<typeof copy>) => { c.abort.abort(); c.ahead?.abort.abort(); };
  return {
    start(audio) {
      if (copy) cut(copy);
      const abort = new AbortController();
      const text = transcribe(audio, abort.signal);
      text.catch(() => undefined); // a dropped or failed copy has no one awaiting it
      const made: NonNullable<typeof copy> = { text, abort };
      copy = made;
      text.then((t) => { if (copy === made) made.ahead = prepare(t.text); }, () => undefined);
    },
    drop() {
      if (copy) cut(copy);
      copy = undefined;
    },
    take(audio) {
      const early = copy;
      copy = undefined;
      if (!early) return { text: transcribe(audio) };
      return { text: early.text.catch(() => transcribe(audio)), ahead: early.ahead };
    },
  };
}
