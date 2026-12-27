import { createRef, useEffect, type ReactNode, type RefObject } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { TraceEvent, TraceJob } from '../../core/trace';
import { AnalysisTime } from './AnalysisTime';
import { AnalysisCost } from './AnalysisCost';
import { AnalysisModels, hasModels } from './AnalysisModels';
import { AnalysisReviews } from './AnalysisReviews';
import { AnalysisWork } from './AnalysisWork';
import { AnalysisAnswers, hasNode, type TowerShape } from './AnalysisAnswers';
import './charts.css';
import './tables.css';
import { Bar, Card, Legend } from './chartParts';
import { phaseTimes, reviewRounds } from './chartRows';
import type { Comparison } from './normal';
import { comparisonOf, summaryOf } from './normal';
import { AnalysisTrend } from './AnalysisTrend';
import { Selection } from './AnalysisSelection';
import { AnalysisData } from './AnalysisData';
import { trend, type Trend } from './trend';
import { focusedEvents, scopedPhases, shownEvents } from './selectors';
import { useTrace } from './store';
import { useStore, useTower } from '../store';
import type { TraceJobSummary } from '../../server/trace-db';
import { jobPlace } from './words';
import { busy, costOf, longestPause, span } from './stats';
import { TONE } from './tones';
import { duration } from './time';
import { eventsOf } from './view';
import { costText } from './words';
import { hasWork } from './workRows';

const WORKING = TONE.measure;
const IDLE = 'var(--line)';

const NONE = new Set<string>();
const answersRef = createRef<HTMLElement>();
const overviewRef = createRef<HTMLElement>();
const timeRef = createRef<HTMLDetailsElement>();
const reviewsRef = createRef<HTMLDetailsElement>();
const workRef = createRef<HTMLDetailsElement>();
const modelsRef = createRef<HTMLDetailsElement>();
const costRef = createRef<HTMLDetailsElement>();
const jobsRef = createRef<HTMLDetailsElement>();
const dataRef = createRef<HTMLDetailsElement>();

function jumpTo(ref: RefObject<HTMLElement | null>) {
  if (ref.current instanceof HTMLDetailsElement) ref.current.open = true;
  ref.current?.scrollIntoView({ block: 'start' });
}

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
  const pause = longestPause(events).ms;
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
    <Card title="In this range" note={`${duration(working)} with a model at work. The longest pause was ${duration(pause)}.`}>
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

interface TrendProps {
  rows: Trend[];
  now: TraceJobSummary;
  onJob: (job: TraceJobSummary) => void;
}

interface PanelProps {
  job: TraceJob;
  focused: TraceEvent[];
  picked: TraceEvent[];
  comparison: Comparison | undefined;
  trend?: TrendProps;
  onOpen: (event: TraceEvent) => void;
  onPick: (events: TraceEvent[]) => void;
  onTrace: () => void;
  onClear: () => void;
  tower: TowerShape | undefined;
  onNode: (node: string) => void;
}

function Fold({ name, hint, foldRef, children }: { name: string; hint: string; foldRef: RefObject<HTMLDetailsElement | null>; children: ReactNode }) {
  return (
    <details ref={foldRef} className="fold">
      <summary>
        <span className="fold-name">{name}</span>
        <span className="dim">{hint}</span>
      </summary>
      <div className="cards">{children}</div>
    </details>
  );
}

/** The analysis cards for the events in range; `focused` is what the time bar and the search leave in scope. */
export function AnalysisPanel({ job, focused, picked, comparison, trend, onOpen, onPick, onTrace, onClear, tower, onNode }: PanelProps) {
  const phases = scopedPhases(job, focused);
  const events = phases.flatMap((p) => p.events);
  const runs = events.filter((e) => e.run !== undefined);
  const total = eventsOf(job).length;
  const hasRuns = runs.length > 0;
  const hasReviews = reviewRounds(phases).length > 0;
  const hasTime = phaseTimes(phases).length > 0;
  const showWork = hasWork(phases);
  const hasCost = costOf(events).known !== undefined;
  const showModels = hasModels(events);
  const sections: [string, RefObject<HTMLElement | null>, boolean][] = [
    ['Answers', answersRef, hasRuns],
    ['Overview', overviewRef, hasRuns],
    ['Time', timeRef, hasRuns && hasTime],
    ['Reviews', reviewsRef, hasRuns && hasReviews],
    ['Work', workRef, hasRuns && showWork],
    ['Models', modelsRef, hasRuns && showModels],
    ['Cost', costRef, hasRuns && hasCost],
    ['Jobs', jobsRef, hasRuns && trend !== undefined],
    ['All the data', dataRef, true],
  ];

  return (
    <section className={picked.length > 0 ? 'panel trace-charts selecting' : 'panel trace-charts'} aria-label="Analysis">
      <div className="panel-scroll">
        <div className="jump-block">
          <nav className="jump">
            {sections
              .filter(([, , shown]) => shown)
              .map(([name, ref]) => (
                <button key={name} onClick={() => jumpTo(ref)}>
                  {name}
                </button>
              ))}
            <span className="dim">{`${focused.length} of ${total} ${total === 1 ? 'event' : 'events'}`}</span>
          </nav>
          {picked.length > 0 && <Selection events={picked} onOpen={onOpen} onTrace={onTrace} onClear={onClear} />}
        </div>
        {hasRuns ? (
          <>
            <section ref={answersRef}>
              <AnalysisAnswers
                job={job}
                events={events}
                partial={focused.length < total}
                comparison={comparison}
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
            {hasTime && (
              <Fold name="Time" hint="where the time went" foldRef={timeRef}>
                <AnalysisTime phases={phases} />
              </Fold>
            )}
            {hasReviews && (
              <Fold name="Reviews" hint="objections and how they ended" foldRef={reviewsRef}>
                <AnalysisReviews phases={phases} onPick={onPick} />
              </Fold>
            )}
            {showWork && (
              <Fold name="Work" hint="files, tools and checks" foldRef={workRef}>
                <AnalysisWork phases={phases} />
              </Fold>
            )}
            {showModels && (
              <Fold name="Models" hint="cut answers, speed, context" foldRef={modelsRef}>
                <AnalysisModels job={job} events={events} onOpen={onOpen} onPick={onPick} />
              </Fold>
            )}
            {hasCost && (
              <Fold name="Cost" hint="by phase, model and run" foldRef={costRef}>
                <AnalysisCost job={job} phases={phases} onOpen={onOpen} />
              </Fold>
            )}
            {trend && (
              <Fold name="Jobs" hint="this one among the last ones" foldRef={jobsRef}>
                <AnalysisTrend rows={trend.rows} now={trend.now} onJob={trend.onJob} />
              </Fold>
            )}
          </>
        ) : (
          <p className="dim">No model runs in this range. Widen it in the time bar.</p>
        )}
        <Fold name="All the data" hint="every event, to sort, filter and download" foldRef={dataRef}>
          <AnalysisData name={job.title ?? job.job ?? job.id} events={picked.length > 0 ? picked : events} phases={job.phases} onOpen={onOpen} />
        </Fold>
      </div>
    </section>
  );
}

function trendOf(now: TraceJobSummary | undefined, jobs: TraceJobSummary[], onJob: (job: TraceJobSummary) => void): TrendProps | undefined {
  const rows = now && trend(now, jobs);
  return rows && now && { rows, now, onJob };
}

/** The analysis space: reads the time bar's range from the store and draws the cards for it. */
export function Analysis() {
  const { job, jobs, range, hidden, picked, query, pick, openEvent, open, goTo, refresh } = useTrace(
    useShallow((s) => ({
      job: s.job,
      jobs: s.jobs,
      range: s.settled,
      hidden: s.hidden,
      picked: s.picked,
      query: s.query,
      pick: s.pick,
      openEvent: s.openEvent,
      open: s.open,
      goTo: s.goTo,
      refresh: s.refresh,
    })),
  );
  const tower = useTower();
  const select = useStore((s) => s.select);
  const loaded = jobs.length > 0;
  useEffect(() => {
    if (!loaded) void refresh();
  }, [loaded, refresh]);
  if (!job) return null;
  const now = summaryOf(job, jobs);
  const focused = focusedEvents(shownEvents(job, range, hidden), NONE, query);
  const pickedEvents = eventsOf(job).filter((e) => picked.has(e.id));
  return (
    <AnalysisPanel
      job={job}
      focused={focused}
      picked={pickedEvents}
      onTrace={() => void goTo('trace')}
      onClear={() => pick([], false)}
      comparison={comparisonOf(job, jobs)}
      trend={trendOf(now, jobs, (j) => void open({ source: j.source, project: j.project ?? null, job: j.job ?? null }))}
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
