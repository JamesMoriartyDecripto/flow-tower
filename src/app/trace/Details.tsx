import type { ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { TraceEvent, TracePhase } from '../../core/trace';
import { EventDetails } from './EventDetails';
import { useFrames, type Frame } from './frames';
import { aloneLine, openedOf, savedLine } from './opened';
import { focusedEvents, shownEvents } from './selectors';
import { useTrace } from './store';
import { busy, costOf, span, summary } from './stats';
import { duration } from './time';
import { eventsOf } from './view';
import { costText, countOf, jobPlace, phaseLine } from './words';

function Figures({ events }: { events: TraceEvent[] }) {
  const runs = events.filter((e) => e.run !== undefined);
  const objections = runs.reduce((sum, e) => sum + (e.run?.findings.length ?? 0), 0);
  const rows: [string, string][] = [
    [duration(span(events)), 'start to end'],
    [duration(busy(runs)), 'a model working'],
    [costText(costOf(events)), 'model cost'],
    [String(runs.length), 'model runs'],
    [String(objections), 'objections'],
  ];
  return (
    <dl className="figures">
      {rows.map(([value, label]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The button that shrinks a frame to an icon in its corner, or brings the icon back at the frame's size. */
export function FrameToggle({ frame, corner = false }: { frame: Frame; corner?: boolean }) {
  const shrunk = useFrames((s) => s.shrunk[frame]);
  const setShrunk = useFrames((s) => s.setShrunk);
  const label = frame === 'feed'
    ? (shrunk ? 'Show the feed' : 'Hide the feed')
    : `${shrunk ? 'Show' : 'Shrink'} the ${frame === 'details' ? 'details' : 'time bar'}`;
  return (
    <button
      className={corner ? `frame-toggle frame-icon ${frame}-icon` : 'frame-toggle'}
      aria-label={label}
      title={label}
      onClick={() => setShrunk(frame, !shrunk)}
    >
      {shrunk ? '+' : '–'}
    </button>
  );
}

function Sheet({ children }: { children: ReactNode }) {
  return (
    <section className="panel trace-detail">
      <FrameToggle frame="details" />
      <div className="panel-scroll">{children}</div>
    </section>
  );
}

/** The left panel of the trace space: the job's figures and phases, or one phase and its events. */
export function Details() {
  const { job, opened, alone, status, phase, event, range, hidden, picked, query, showPhase, openEvent, removeOpened } = useTrace(
    useShallow((s) => ({
      job: s.job,
      opened: s.opened,
      alone: s.alone,
      status: s.status,
      phase: s.phase,
      event: s.event,
      range: s.settled,
      hidden: s.hidden,
      picked: s.picked,
      query: s.query,
      showPhase: s.showPhase,
      openEvent: s.openEvent,
      removeOpened: s.removeOpened,
    })),
  );
  const shrunk = useFrames((s) => s.shrunk.details);
  const savedFile = openedOf(opened, job);
  if (shrunk) return <FrameToggle frame="details" corner />;
  if (!job) {
    return status === 'error' ? (
      <Sheet>
        <p>The records of this job cannot be read.</p>
      </Sheet>
    ) : null;
  }
  const all = eventsOf(job);
  const open = all.find((e) => e.id === event);
  if (open) {
    return (
      <Sheet>
        <nav className="trail">
          <button onClick={() => useTrace.setState({ event: undefined })}>Back</button>
        </nav>
        <EventDetails key={open.id} event={open} />
      </Sheet>
    );
  }
  const keep = new Set(focusedEvents(shownEvents(job, range, hidden), picked, query));
  const visible = (events: TraceEvent[]) => events.filter((e) => keep.has(e));
  const current: TracePhase | undefined = phase === undefined ? undefined : job.phases[phase];
  const events = visible(current ? current.events : all);
  const filtered = keep.size < all.length ? <p className="dim">only {keep.size} of {countOf(all.length, 'event', 'events')}</p> : null;
  const rebuilt = all.some((e) => e.run?.rebuilt) ? <p className="dim">Rebuilt from logs: single calls have no time, long results are cut.</p> : null;
  return (
    <Sheet>
      <nav className="trail">
        <button onClick={() => useTrace.setState({ phase: undefined, event: undefined })}>Whole job</button>
        {current && (
          <>
            {' › '}
            <span>{current.name}</span>
          </>
        )}
      </nav>
      {current ? (
        <>
          <h2>{current.name}</h2>
          <p>{phaseLine(events)}</p>
          {filtered}
          {rebuilt}
          {events.map((e) => (
            <button key={e.id} className="row" onClick={() => openEvent(e.id)}>
              {e.title}
            </button>
          ))}
        </>
      ) : (
        <>
          <h2>{job.title ?? job.id}</h2>
          <p className="dim">{jobPlace(job)}</p>
          {alone && savedFile && <p className="dim">{aloneLine(savedFile)}</p>}
          {savedFile && (
            <p className="dim">
              {savedLine(savedFile)} · <button onClick={() => removeOpened(job)}>Remove</button>
            </p>
          )}
          {filtered}
          <Figures events={events} />
          {rebuilt}
          {keep.size === all.length && (
            <>
              <h3>In short</h3>
              {summary(job).map((line) => (
                <p key={line}>{line}</p>
              ))}
            </>
          )}
          <h3>Phases</h3>
          {job.phases.map((p, index) => (
            <button key={index} className="row" onClick={() => showPhase(index, false)}>
              <b>{p.name}</b> <span>{phaseLine(visible(p.events))}</span>
            </button>
          ))}
        </>
      )}
    </Sheet>
  );
}
