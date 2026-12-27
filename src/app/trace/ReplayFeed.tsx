import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { FrameToggle } from './Details';
import { useFrames } from './frames';
import { useMoment } from './feedMoment';
import { errorsUpTo, feedAt, feedLines, type FeedFilter, type FeedLine } from './feedModel';
import { runningAt, type Working } from './feedNow';
import { focusedEvents, shownEvents } from './selectors';
import { clipIds, useTrace } from './store';
import { axisOf } from './selectors';
import { clock, usd } from './time';
import { eventsOf } from './view';
import './feed.css';

type TraceStateLike = Parameters<typeof clipIds>[0];
type FeedState = Omit<TraceStateLike, 'head' | 'from'>;

function withoutHead({ head, from, ...rest }: TraceStateLike): FeedState {
  return rest;
}

function feedLinesOf(state: FeedState): FeedLine[] {
  if (!state.job) return [];
  const events = focusedEvents(shownEvents(state.job, state.settled, state.hidden), state.picked, state.query);
  const ids = new Set(clipIds(state));
  return feedLines(ids.size > 0 ? events.filter((event) => ids.has(event.id)) : events);
}

function nowText(working: Working): string {
  const step = working.now;
  const doing = step ? (step.target ? `${step.name} ${step.target}` : step.name) : 'idle';
  return `${working.agent}${working.model ? ` (${working.model})` : ''}: ${doing}`;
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
  const lines = useMemo(() => feedLinesOf(state), [state]);
  if (!state.job || moment === undefined) return <h2>Replay</h2>;
  const job = state.job;
  const working = runningAt(eventsOf(state.job), moment);
  const errors = errorsUpTo(lines, moment);
  return (
    <>
      <h2>Replay · {clock(moment)}</h2>
      {errors > 0 && <p>{`${errors} errors so far`}</p>}
      <h3>Now</h3>
      {working.length === 0 && <p>Nobody is working at this moment.</p>}
      {working.map((run) => {
        const text = nowText(run);
        return (
          <div className="feed-now" key={run.event} title={`${text}, ${run.calls ?? 0} calls, ${usd(run.cost)} so far`}>
            {text} · {run.calls !== undefined && `${run.calls} calls`} · {usd(run.cost)} so far
          </div>
        );
      })}
      <div className="feed-filters">
        {FILTERS.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
            {label}
          </button>
        ))}
      </div>
      <div className="feed">
        {feedAt(lines, moment, filter).map((line) => (
          <button type="button" key={line.id} className={`feed-row ${line.tone}`} title={`${clock(line.at)} ${line.who} ${line.what}`} onClick={() => useTrace.getState().openCall(line.event, line.step, axisOf(job).x(line.at))}>
            <span className="t">{clock(line.at)}</span>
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
