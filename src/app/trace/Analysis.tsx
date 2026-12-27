import { createRef, type RefObject } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { TraceEvent, TraceJob } from '../../core/trace';
import { AnalysisTime } from './AnalysisTime';
import { AnalysisCost } from './AnalysisCost';
import { AnalysisReviews } from './AnalysisReviews';
import { AnalysisWork } from './AnalysisWork';
import { AnalysisAnswers, hasNode, type TowerShape } from './AnalysisAnswers';
import './charts.css';
import { Bar, Card, Legend } from './chartParts';
import { reviewRounds } from './chartRows';
import { axisOf, focusedEvents, scopedPhases, shownEvents } from './selectors';
import { useTrace } from './store';
import { useStore, useTower } from '../store';
import { jobPlace } from './words';
import { busy, costOf, span } from './stats';
import { TONE } from './tones';
import { duration, type TimeAxis } from './time';
import { eventsOf } from './view';
import { costText } from './words';

const WORKING = TONE.measure;
const IDLE = 'var(--line)';

const answersRef = createRef<HTMLElement>();
const overviewRef = createRef<HTMLElement>();
const timeRef = createRef<HTMLElement>();
const reviewsRef = createRef<HTMLElement>();
const workRef = createRef<HTMLElement>();
const costRef = createRef<HTMLElement>();
const SECTIONS: [string, RefObject<HTMLElement | null>][] = [
  ['Answers', answersRef],
  ['Overview', overviewRef],
  ['Time', timeRef],
  ['Reviews', reviewsRef],
  ['Work', workRef],
  ['Cost', costRef],
];

function Figures({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="figures">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Overview({ events, runs }: { events: TraceEvent[]; runs: TraceEvent[] }) {
  const all = span(events);
  const working = busy(runs);
  const idle = all - working;
  const share = all > 0 ? Math.round((100 * working) / all) : 0;
  const objections = runs.reduce((sum, e) => sum + (e.run?.findings.length ?? 0), 0);
  const failed = runs.filter((e) => e.failed).length;
  const rows: [string, string][] = [
    ['Start to end', duration(all)],
    ['A model working', duration(working)],
    ['Model cost', costText(costOf(events))],
    ['Model runs', String(runs.length)],
    ['Objections', String(objections)],
    ['Did not finish', String(failed)],
  ];
  return (
    <Card title="In this range" note={`A model was working for ${share}% of the time from start to end.`}>
      <Figures rows={rows} />
      <Bar
        name="Time"
        max={all || 1}
        parts={[
          { value: working, color: WORKING, tip: `A model was working for ${duration(working)}` },
          { value: idle, color: IDLE, tip: `No model working for ${duration(idle)}` },
        ]}
        label={`${share}%`}
      />
      <Legend
        items={[
          [WORKING, 'a model working'],
          [IDLE, 'no model working'],
        ]}
      />
    </Card>
  );
}

interface PanelProps {
  job: TraceJob;
  focused: TraceEvent[];
  time: TimeAxis;
  range: [number, number];
  onOpen: (event: TraceEvent) => void;
  onPick: (events: TraceEvent[]) => void;
  tower: TowerShape | undefined;
  onNode: (node: string) => void;
}

/** The analysis cards for the events in range; `focused` is what the time bar has in scope. */
export function AnalysisPanel({ job, focused, time, range, onOpen, onPick, tower, onNode }: PanelProps) {
  const phases = scopedPhases(job, focused);
  const events = phases.flatMap((p) => p.events);
  const runs = events.filter((e) => e.run !== undefined);
  const total = eventsOf(job).length;
  const hasReviews = reviewRounds(phases).length > 0;

  return (
    <section className="panel trace-charts" aria-label="Analysis">
      <div className="panel-scroll">
        <nav className="jump">
          {SECTIONS.filter(([name]) => name !== 'Reviews' || hasReviews).map(([name, ref]) => (
            <button key={name} onClick={() => ref.current?.scrollIntoView({ block: 'start' })}>
              {name}
            </button>
          ))}
          <span className="dim">{`${focused.length} of ${total} ${total === 1 ? 'event' : 'events'}`}</span>
        </nav>
        {runs.length === 0 ? (
          <p className="dim">No model runs in this range.</p>
        ) : (
          <>
            <section ref={answersRef}>
              <AnalysisAnswers
                job={job}
                events={events}
                partial={focused.length < total}
                comparison={undefined}
                tower={tower}
                onPick={onPick}
                onNode={onNode}
              />
            </section>
            <section ref={overviewRef}>
              <h1>Overview</h1>
              <p className="dim">{jobPlace(job)}</p>
              <div className="cards">
                <Overview events={events} runs={runs} />
              </div>
            </section>
            <section ref={timeRef}>
              <h1>Time</h1>
              <div className="cards">
                <AnalysisTime phases={phases} time={time} range={range} onOpen={onOpen} />
              </div>
            </section>
            {hasReviews && (
              <section ref={reviewsRef}>
                <h1>Reviews</h1>
                <div className="cards">
                  <AnalysisReviews phases={phases} />
                </div>
              </section>
            )}
            <section ref={workRef}>
              <h1>Work</h1>
              <div className="cards">
                <AnalysisWork phases={phases} />
              </div>
            </section>
            <section ref={costRef}>
              <h1>Cost</h1>
              <div className="cards">
                <AnalysisCost job={job} phases={phases} onOpen={onOpen} />
              </div>
            </section>
          </>
        )}
      </div>
    </section>
  );
}

/** The analysis space: reads the time bar's range from the store and draws the cards for it. */
export function Analysis() {
  const { job, range, hidden, picked, query, pick, openEvent, goTo } = useTrace(
    useShallow((s) => ({
      job: s.job,
      range: s.settled,
      hidden: s.hidden,
      picked: s.picked,
      query: s.query,
      pick: s.pick,
      openEvent: s.openEvent,
      goTo: s.goTo,
    })),
  );
  const tower = useTower();
  const select = useStore((s) => s.select);
  if (!job) return null;
  const focused = focusedEvents(shownEvents(job, range, hidden), picked, query);
  return (
    <AnalysisPanel
      job={job}
      focused={focused}
      time={axisOf(job)}
      range={range}
      onOpen={(e) => {
        openEvent(e.id);
        void goTo('trace');
      }}
      onPick={(events) => pick(events.map((e) => e.id), false)}
      tower={tower}
      onNode={(node) => {
        void goTo('tower');
        if (hasNode(tower, node)) select(node);
      }}
    />
  );
}
