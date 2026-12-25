export const abortError = () => new DOMException('The tour was stopped', 'AbortError');

/**
 * Rejects as soon as the tour is stopped or jumped, so no wait outlives its loop. drained() and timers
 * would otherwise keep a stopped tour talking or moving the view.
 */
export function until<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(abortError());
    signal.addEventListener('abort', stop, { once: true });
    work.then(
      (v) => { signal.removeEventListener('abort', stop); resolve(v); },
      (e) => { signal.removeEventListener('abort', stop); reject(e); },
    );
  });
}

/** A pause that ends early when the tour stops; the timer is cleared so nothing fires late. */
export function pause(ms: number, signal: AbortSignal): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return until(new Promise<void>((r) => { timer = setTimeout(r, ms); }), signal)
    .finally(() => clearTimeout(timer));
}

/** The pause after a sentence, then the user's turn: the mic is only useful again once they stop, but never wait for ever. */
export async function settle(deps: { busy(): boolean }, ms: number, signal: AbortSignal) {
  await pause(ms, signal);
  if (deps.busy()) {
    let waited = 0;
    while (deps.busy() && waited < 8000) { await pause(250, signal); waited += 250; }
  }
}

/** Captions-only reading time: at least 2 s, and about 15 characters a second for longer sentences. */
export const readTime = (sentence: string) => Math.max(2000, (sentence.length / 15) * 1000);
