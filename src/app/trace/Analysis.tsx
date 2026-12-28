import { createRef, useEffect, type RefObject } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { TraceEvent, TraceJob } from '../../core/trace';
import { hasNode, type TowerShape } from './NodeTable';
import './charts.css';
import './tables.css';
import { phaseTimes, reviewRounds } from './chartRows';
import type { Comparison } from './normal';
import { comparisonOf, summaryOf } from './normal';
import { Selection } from './AnalysisSelection';
import { AnalysisData } from './AnalysisData';
import { trend, type Trend } from './trend';
import { focusedEvents, scopedPhases, shownEvents } from './selectors';
import { useTrace } from './store';
import { useStore, useTower } from '../store';
import type { TraceJobSummary } from '../../server/trace-db';
import { costOf } from './stats';
import { eventsOf } from './view';
import { fileTable, hasWork } from './workRows';
import { agentHues, runDots } from './costRows';
import { callRates, contextLines } from './modelCalls';
import { Head } from './board/Head';
import { Tiles } from './board/Tiles';
import { tiles } from './board/tiles';
import { TimeChart } from './board/TimeChart';
import { MoneyFlow } from './board/MoneyFlow';
import { TriesChart } from './board/TriesChart';
import { ReviewFlow } from './board/ReviewFlow';
import { RoundsChart } from './board/RoundsChart';
import { RunsChart } from './board/RunsChart';
import { FilesChart } from './board/FilesChart';
import { ToolsChart } from './board/ToolsChart';
import { ContextChart } from './board/ContextChart';
import { SpeedChart } from './board/SpeedChart';
import { MoreCharts } from './board/MoreCharts';

const NONE = new Set<string>();
const answersRef = createRef<HTMLElement>();
const timeRef = createRef<HTMLElement>();
const moneyRef = createRef<HTMLElement>();
const reviewsRef = createRef<HTMLElement>();
const workRef = createRef<HTMLElement>();
const modelsRef = createRef<HTMLElement>();
const dataRef = createRef<HTMLElement>();

function jumpTo(ref: RefObject<HTMLElement | null>) {
  ref.current?.firstElementChild?.scrollIntoView({ block: 'start' });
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
  onFile: (file: string) => void;
  onTrace: () => void;
  onClear: () => void;
  tower: TowerShape | undefined;
  onNode: (node: string) => void;
}

/** The analysis cards for the events in range; `focused` is what the time bar and the search leave in scope. */
export function AnalysisPanel({ job, focused, picked, comparison, trend, onOpen, onPick, onFile, onTrace, onClear, tower, onNode }: PanelProps) {
  const phases = scopedPhases(job, focused);
  const events = phases.flatMap((p) => p.events);
  const runs = events.filter((e) => e.run !== undefined);
  const total = eventsOf(job).length;
  const hasRuns = runs.length > 0;
  const hues = agentHues(eventsOf(job));
  const hasTime = phaseTimes(phases).length > 0;
  const hasCost = costOf(events).known !== undefined;
  const hasReviews = reviewRounds(phases).length > 0;
  const showWork = hasWork(phases) || runDots(events, hues).length > 0;
  const showModels = callRates(events).length > 0 || contextLines(events).length > 0;
  const one = (event: TraceEvent) => onPick([event]);
  const sections: [string, RefObject<HTMLElement | null>, boolean][] = [
    ['Answers', answersRef, hasRuns],
    ['Time', timeRef, hasRuns && hasTime],
    ['Money', moneyRef, hasRuns && hasCost],
    ['Reviews', reviewsRef, hasRuns && hasReviews],
    ['Work', workRef, hasRuns && showWork],
    ['Models', modelsRef, hasRuns && showModels],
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
                <button key={name} className="chip clickable" onClick={() => jumpTo(ref)}>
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
              <Head job={job} phases={phases} partial={focused.length < total} comparison={comparison} onPick={onPick} onNode={onNode} tower={tower} />
              <Tiles tiles={tiles(events, trend?.rows, comparison)} onJob={(j) => trend?.onJob(j)} />
            </section>
            <div className="board">
              <section ref={timeRef} className="board-part" aria-label="Time">
                <TimeChart phases={phases} hues={hues} onPick={onPick} />
              </section>
              <section ref={moneyRef} className="board-part" aria-label="Money">
                <MoneyFlow phases={phases} hues={hues} onPick={onPick} />
                <TriesChart events={events} phases={phases} hues={hues} onPick={one} />
              </section>
              <section ref={reviewsRef} className="board-part" aria-label="Reviews">
                <ReviewFlow events={events} hues={hues} onPick={onPick} />
                <RoundsChart phases={phases} onPick={onPick} />
              </section>
              <section ref={workRef} className="board-part" aria-label="Work">
                <RunsChart events={events} phases={phases} hues={hues} onPick={onPick} />
                <ToolsChart events={events} onPick={onPick} />
                <FilesChart table={fileTable(phases)} onPick={onPick} onFile={onFile} />
              </section>
              <section ref={modelsRef} className="board-part" aria-label="Models">
                <ContextChart events={events} hues={hues} onPick={one} />
                <SpeedChart events={events} hues={hues} onPick={one} />
              </section>
              <MoreCharts events={events} onPick={onPick} />
            </div>
          </>
        ) : (
          <p className="dim">No model runs in this range. Widen it in the time bar.</p>
        )}
        <section ref={dataRef} aria-label="All the data">
          <h1>All the data</h1>
          <AnalysisData
            name={job.title ?? job.job ?? job.id}
            events={picked.length > 0 ? picked : events}
            phases={job.phases}
            tower={tower}
            onOpen={onOpen}
            onNode={onNode}
          />
        </section>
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
  const { job, jobs, range, hidden, picked, query, pick, openEvent, open, goTo, refresh, search } = useTrace(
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
      search: s.search,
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
      onFile={search}
      tower={tower}
      onNode={(node) => {
        void goTo('tower');
        if (hasNode(tower, node)) select(node);
      }}
    />
  );
}
