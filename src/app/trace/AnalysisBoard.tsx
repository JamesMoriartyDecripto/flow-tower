import type { RefObject } from 'react';
import type { TraceEvent, TraceJob } from '../../core/trace';
import type { TraceJobSummary } from '../../server/trace-db';
import type { TowerShape } from './NodeTable';
import type { Comparison } from './normal';
import type { Trend } from './trend';
import { phaseTimes, reviewRounds } from './chartRows';
import { scopedPhases } from './selectors';
import { costOf } from './stats';
import { eventsOf } from './view';
import { fileTable, hasWork } from './workRows';
import { agentHues, runDots } from './costRows';
import { callRates, contextLines } from './modelCalls';
import { Head } from './board/Head';
import { Tiles } from './board/Tiles';
import { tiles } from './board/tileModel';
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

export type BoardRefs = Record<'answers' | 'time' | 'money' | 'reviews' | 'work' | 'models', RefObject<HTMLElement | null>>;

/** What the board draws for the events in view: its phases and events, the agent colours, and which sections have something to show. */
export function boardOf(job: TraceJob, focused: TraceEvent[]) {
  const phases = scopedPhases(job, focused);
  const events = phases.flatMap((p) => p.events);
  const total = eventsOf(job).length;
  const hasRuns = events.some((e) => e.run !== undefined);
  const hues = agentHues(eventsOf(job));
  return {
    phases,
    events,
    hues,
    total,
    partial: focused.length < total,
    hasRuns,
    shows: {
      time: hasRuns && phaseTimes(phases).length > 0,
      money: hasRuns && costOf(events).known !== undefined,
      reviews: hasRuns && reviewRounds(phases).length > 0,
      work: hasRuns && (hasWork(phases) || runDots(events, hues).length > 0),
      models: hasRuns && (callRates(events).length > 0 || contextLines(events).length > 0),
    },
  };
}

export type Board = ReturnType<typeof boardOf>;

interface BoardProps {
  job: TraceJob;
  board: Board;
  comparison: Comparison | undefined;
  rows: Trend[] | undefined;
  onJob: (job: TraceJobSummary) => void;
  onPick: (events: TraceEvent[]) => void;
  onFile: (file: string) => void;
  onNode: (node: string) => void;
  tower?: TowerShape;
  refs?: BoardRefs;
  print?: boolean;
}

/** The answers and the cards of one job's Analysis for the events in view; the same on screen and on paper. */
export function AnalysisBoard({ job, board, comparison, rows, onJob, onPick, onFile, onNode, tower, refs, print }: BoardProps) {
  if (!board.hasRuns) return <p className="dim">No model runs in this range. Widen it in the time bar.</p>;
  const { phases, events, hues } = board;
  const one = (event: TraceEvent) => onPick([event]);
  return (
    <>
      <section ref={refs?.answers}>
        <Head job={job} phases={phases} partial={board.partial} comparison={comparison} onPick={onPick} onNode={onNode} tower={tower} print={print} />
        <Tiles tiles={tiles(events, rows, comparison)} onJob={onJob} />
      </section>
      <div className="board">
        <section ref={refs?.time} className="board-part" aria-label="Time">
          <TimeChart phases={phases} hues={hues} onPick={onPick} />
        </section>
        <section ref={refs?.money} className="board-part" aria-label="Money">
          <MoneyFlow phases={phases} hues={hues} onPick={onPick} />
          <TriesChart events={events} phases={phases} hues={hues} onPick={one} />
        </section>
        <section ref={refs?.reviews} className="board-part" aria-label="Reviews">
          <ReviewFlow events={events} hues={hues} onPick={onPick} />
          <RoundsChart phases={phases} onPick={onPick} />
        </section>
        <section ref={refs?.work} className="board-part" aria-label="Work">
          <RunsChart events={events} phases={phases} hues={hues} onPick={onPick} />
          <ToolsChart events={events} onPick={onPick} />
          <FilesChart table={fileTable(phases)} onPick={onPick} onFile={onFile} />
        </section>
        <section ref={refs?.models} className="board-part" aria-label="Models">
          <ContextChart events={events} hues={hues} onPick={one} />
          <SpeedChart events={events} hues={hues} onPick={one} />
        </section>
        <MoreCharts events={events} onPick={onPick} print={print} />
      </div>
    </>
  );
}
