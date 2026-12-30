import { createRef, useEffect, type RefObject } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { TraceEvent, TraceJob } from '../../core/trace';
import { hasNode, type TowerShape } from './NodeTable';
import './charts.css';
import './tables.css';
import type { Comparison } from './normal';
import { comparisonOf, summaryOf } from './normal';
import { Selection } from './AnalysisSelection';
import { AnalysisData } from './AnalysisData';
import { trend, type Trend } from './trend';
import { focusedEvents, shownEvents } from './selectors';
import { useTrace } from './store';
import { useStore, useTower } from '../store';
import type { TraceJobSummary } from '../../server/trace-db';
import { eventsOf } from './view';
import { AnalysisBoard, boardOf, type BoardRefs } from './AnalysisBoard';
import { AnalysisPdf, type PdfView } from './AnalysisPdf';
import { openedOf } from './opened';

const NONE = new Set<string>();
const refs: BoardRefs = {
  answers: createRef<HTMLElement>(),
  time: createRef<HTMLElement>(),
  money: createRef<HTMLElement>(),
  reviews: createRef<HTMLElement>(),
  work: createRef<HTMLElement>(),
  models: createRef<HTMLElement>(),
};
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
  pdf?: PdfView;
}

/** The analysis cards for the events in range; `focused` is what the time bar and the search leave in scope. */
export function AnalysisPanel({ job, focused, picked, comparison, trend, onOpen, onPick, onFile, onTrace, onClear, tower, onNode, pdf }: PanelProps) {
  const board = boardOf(job, focused);
  const sections: [string, RefObject<HTMLElement | null>, boolean][] = [
    ['Answers', refs.answers, board.hasRuns],
    ['Time', refs.time, board.shows.time],
    ['Money', refs.money, board.shows.money],
    ['Reviews', refs.reviews, board.shows.reviews],
    ['Work', refs.work, board.shows.work],
    ['Models', refs.models, board.shows.models],
    ['All the data', dataRef, true],
  ];

  return (
    <section className={picked.length > 0 ? 'panel trace-charts selecting' : 'panel trace-charts'} aria-label="Analysis">
      <div className="panel-scroll">
        <div className="jump-block">
          <div className="jump-row">
            <nav className="jump">
              {sections
                .filter(([, , shown]) => shown)
                .map(([name, ref]) => (
                  <button key={name} className="chip clickable" onClick={() => jumpTo(ref)}>
                    {name}
                  </button>
                ))}
              <span className="dim">{`${focused.length} of ${board.total} ${board.total === 1 ? 'event' : 'events'}`}</span>
            </nav>
            {pdf && board.hasRuns && <AnalysisPdf job={job} {...pdf} />}
          </div>
          {picked.length > 0 && <Selection events={picked} onOpen={onOpen} onTrace={onTrace} onClear={onClear} />}
        </div>
        <AnalysisBoard
          job={job}
          board={board}
          comparison={comparison}
          rows={trend?.rows}
          onJob={(j) => trend?.onJob(j)}
          onPick={onPick}
          onFile={onFile}
          onNode={onNode}
          tower={tower}
          refs={refs}
        />
        <section ref={dataRef} aria-label="All the data">
          <h1>All the data</h1>
          <AnalysisData
            events={picked.length > 0 ? picked : board.events}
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
  const { job, jobs, opened, range, hidden, picked, query, pick, openEvent, open, goTo, refresh, search } = useTrace(
    useShallow((s) => ({
      job: s.job,
      jobs: s.jobs,
      opened: s.opened,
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
      pdf={{ jobs, range, hidden, query, fromFile: openedOf(opened, job) !== undefined }}
    />
  );
}
