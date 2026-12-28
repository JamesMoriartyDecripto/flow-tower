import { transcribe, type Transcript } from './transcribe';

/** The early copy of the phrase being spoken (MicEvents.early): at most one, and it is dropped when the user goes on. */
export interface Early {
  start(audio: Blob, format: string): void;
  drop(): void;
  /** The transcript of the finished clip: the early copy's when it worked, else an upload of the clip. */
  take(audio: Blob, format: string): Promise<Transcript>;
}

export function createEarly(): Early {
  let copy: { text: Promise<Transcript>; abort: AbortController } | undefined;
  return {
    start(audio, format) {
      copy?.abort.abort();
      const abort = new AbortController();
      const text = transcribe(audio, format, abort.signal);
      text.catch(() => undefined); // a dropped or failed copy has no one awaiting it
      copy = { text, abort };
    },
    drop() {
      copy?.abort.abort();
      copy = undefined;
    },
    take(audio, format) {
      const early = copy;
      copy = undefined;
      return early ? early.text.catch(() => transcribe(audio, format)) : transcribe(audio, format);
    },
  };
}
