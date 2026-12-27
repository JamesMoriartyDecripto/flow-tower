import { useEffect, useState } from 'react';
import { clipSpans, useTrace } from './store';
import { lineAt } from './replay';
import { axisOf } from './selectors';

const MOMENT_MS = 125;

type TraceStateLike = Parameters<typeof clipSpans>[0];

/** The axis time the replay is at; the end of the job at rest with no start chosen. Undefined without a job. */
export function momentOf(state: TraceStateLike): number | undefined {
  const { job, head, from } = state;
  if (!job) return undefined;
  const time = axisOf(job);
  if (head === undefined && from === undefined) return time.t(1);
  return time.t(lineAt(head, clipSpans(state), from));
}

/** The moment of the replay, updated at most 8 times a second while playing and at once otherwise. */
export function useMoment(): number | undefined {
  const [moment, setMoment] = useState(() => momentOf(useTrace.getState()));
  useEffect(() => {
    let last = -Infinity;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = () => {
      timer = undefined;
      last = Date.now();
      setMoment(momentOf(useTrace.getState()));
    };
    const unsubscribe = useTrace.subscribe((state) => {
      if (!state.playing) {
        clearTimeout(timer);
        show();
        return;
      }
      if (timer === undefined) timer = setTimeout(show, Math.max(0, last + MOMENT_MS - Date.now()));
    });
    show();
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, []);
  return moment;
}
