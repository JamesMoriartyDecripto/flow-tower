import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { FrameToggle } from './Details';
import { useFrames } from './frames';
import { useMoment } from './feedMoment';
import { feedEvents, linesOf } from './feedLinesOf';
import { errorsUpTo, feedAt, type FeedFilter, type FeedLine } from './feedModel';
import { nowLines, runningAt } from './feedNow';
import { clipIds, useTrace } from './store';
import { axisOf } from './selectors';
import { clock } from './time';
import { eventsOf } from './view';
import { countOf } from './words';
import './feed.css';

type TraceStateLike = Parameters<typeof clipIds>[0];
type FeedState = Omit<TraceStateLike, 'head' | 'from'>;

function withoutHead({ head, from, ...rest }: TraceStateLike): FeedState {
  return rest;
}

const FILTERS: [FeedFilter, string][] = [
  ['all', 'All'],
  ['calls', 'Calls'],
  ['errors', 'Errors'],
];

const GLYPH: Record<FeedLine['tone'], string> = { run: '▸', done: '✓', error: '✕', info: '·' };

function FeedBody() {
  const state = useTrace(useShallow(withoutHead));
  const moment = useMoment();
  const [filter, setFilter] = useState<FeedFilter>('all');
  const lines = useMemo(() => linesOf(state), [state]);
  const shown = useMemo(() => feedEvents(state), [state]);
  if (!state.job || moment === undefined) return <h2>Replay</h2>;
  const job = state.job;
  const started = Math.min(...eventsOf(job).map((e) => e.start));
  const working = runningAt(shown, moment);
  const errors = errorsUpTo(lines, moment);
  return (
    <>
      <header className="feed-head">
        <h2>Replay · {clock(moment, started)}</h2>
        {errors > 0 && <span className="feed-errors">{`${countOf(errors, 'error', 'errors')} so far`}</span>}
      </header>
      <h3>Now</h3>
      {working.length === 0 && <p>Nobody is working at this moment.</p>}
      {working.map((run) => (
        <div className="feed-now" key={run.event}>
          {nowLines(run).map((line) => (
            <span key={line}>{line}</span>
          ))}
        </div>
      ))}
      <div className="feed-filters">
        {FILTERS.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
            {label}
          </button>
        ))}
        <button type="button" className="feed-stop" aria-pressed={state.stopAtErrors} onClick={() => useTrace.setState({ stopAtErrors: !state.stopAtErrors })}>
          Stop at errors
        </button>
      </div>
      <div className="feed">
        {feedAt(lines, moment, filter).map((line) => (
          <button type="button" key={line.id} className={`feed-row ${line.tone}`} title={`${clock(line.at, started)} ${line.who} ${line.full}`} onClick={() => useTrace.getState().openCall(line.event, line.step, axisOf(job).x(line.at))}>
            <span className="t">{clock(line.at, started)}</span>
            <span className="k">{GLYPH[line.tone]}</span>
            <span className="msg">
              <span className="who">{line.who}</span> {line.what}
              {line.count > 1 && <span className="feed-repeat"> ×{line.count}</span>}
            </span>
          </button>
        ))}
      </div>
    </>
  );
}

/** The replay feed on the right of the trace space; shrinks to an icon in its corner like the other frames. */
export function ReplayFeed() {
  const shrunk = useFrames((s) => s.shrunk.feed);
  if (shrunk) return <FrameToggle frame="feed" corner />;
  return (
    <section className="panel trace-feed" aria-label="Replay feed">
      <FrameToggle frame="feed" />
      <FeedBody />
    </section>
  );
}
