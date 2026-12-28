import type { TraceEvent, TraceJob, TracePhase, TraceRun, TraceText } from '../../core/trace';
import type { TraceJobSummary } from '../../server/trace-db';
import { modelRows } from '../trace/costRows';
import { phaseTimes, reviewRounds } from '../trace/chartRows';
import { well, wrong } from '../trace/causes';
import { judge, openItems } from '../trace/judge';
import { improvements } from '../trace/board/improve';
import { nodeRows } from '../trace/nodeRows';
import { compare, summaryOf } from '../trace/normal';
import { checkCounts, fileTable, topTools, workers } from '../trace/workRows';
import { focusedEvents, scopedPhases, shownEvents } from '../trace/selectors';
import { busy, costOf, longestPause, outcomes, span } from '../trace/stats';
import { duration } from '../trace/time';
import { eventsOf, isProblem, toolsOf, trackOf, tracksOf } from '../trace/view';
import { costText, countOf, jobLabel, phaseLine } from '../trace/words';

export interface JobView {
  job: TraceJob;
  range: [number, number];
  hidden: Set<string>;
  picked: Set<string>;
  query: string;
  phase?: number;
  event?: string;
  call?: number;
  listed?: TraceJobSummary[];
}

export interface Placed {
  event: TraceEvent;
  number: number;
  phase: number;
}

interface Row {
  label: string;
  value: string;
}

type Topic = 'time' | 'cost' | 'reviews' | 'files' | 'tools' | 'problems' | 'nodes';

const TEXT_LIMIT = 160;
const GROUP_LIMIT = 20;
const PHASE_EVENT_LIMIT = 40;
const FOUND_LIMIT = 15;

export function clip(text: string, limit = TEXT_LIMIT): string {
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

export function capped<T>(items: T[], limit: number): { items: T[]; more: number } {
  return { items: items.slice(0, limit), more: Math.max(0, items.length - limit) };
}

/** The tool call number (1-based, among the event's tool calls) of the run step at `call`, or undefined when it is a model call. */
export function toolNumberOf(event: TraceEvent, call: number | undefined): number | undefined {
  const step = call === undefined ? undefined : event.run?.steps[call];
  if (step?.kind !== 'tool') return undefined;
  return toolsOf(event).indexOf(step) + 1;
}

/** Every event of the job with its number and its phase number, both counted from 1 in job order. */
export function placed(job: TraceJob): Placed[] {
  return job.phases
    .flatMap((phase, i) => phase.events.map((event) => ({ event, phase: i + 1 })))
    .map((p, k) => ({ ...p, number: k + 1 }));
}

function inView(view: JobView): TraceEvent[] {
  return focusedEvents(shownEvents(view.job, view.range, view.hidden), view.picked, view.query);
}

function eventRow({ event, number }: Placed) {
  return {
    number,
    who: trackOf(event),
    title: clip(event.title),
    time: duration(event.end - event.start),
    cost: costText(costOf([event])),
    failed: event.failed,
    objections: event.run?.findings.length ?? 0,
  };
}

function haystack(event: TraceEvent): string {
  const run = event.run;
  const parts = [
    event.title,
    trackOf(event),
    ...(run?.files ?? []),
    ...toolsOf(event).flatMap((s) => [s.name, s.target ?? '']),
    ...(run?.findings ?? []).flatMap((f) => [f.file ?? '', f.what]),
  ];
  return parts.join('\n').toLowerCase();
}

function row(label: string, value: string): Row {
  return { label, value };
}

/** The text of a run's prompt: its input named task, else the one named prompt, else the first input. */
export function promptOf(run: TraceRun | undefined): TraceText | undefined {
  const inputs = run?.inputs ?? [];
  return (inputs.find((i) => i.name === 'task') ?? inputs.find((i) => i.name === 'prompt') ?? inputs[0])?.text;
}

/** The texts of points, cut and capped like the other lists of a report. */
function pointTexts(points: { text: string }[]) {
  const { items, more } = capped(points, GROUP_LIMIT);
  return { items: items.map((p) => clip(p.text)), more };
}

function improvementsOf(phases: TracePhase[]) {
  const { items, more } = capped(improvements(phases), GROUP_LIMIT);
  return { items: items.map((f) => ({ text: clip(f.text), why: clip(f.why) })), more };
}

function comparedWithEarlier(view: JobView) {
  const listed = view.listed ?? [];
  const current = summaryOf(view.job, listed);
  if (!current) return null;
  const { earlier, rows } = compare(current, listed);
  return { earlier, rows };
}

export function overview(view: JobView) {
  const { job } = view;
  const focused = inView(view);
  const filtered = view.hidden.size > 0 || view.picked.size > 0 || view.query !== '';
  const verdict = judge(job);
  const open = openItems(job);
  return {
    job: jobLabel(job),
    title: job.title ?? null,
    in_view: focused.length === eventsOf(job).length ? 'the whole job' : 'a part',
    runs: focused.filter((e) => e.run).length,
    cost: costText(costOf(focused)),
    start_to_end: duration(span(focused)),
    a_model_working: duration(busy(focused.filter((e) => e.run))),
    objections: outcomes(focused),
    did_not_finish: focused.filter((e) => e.run && e.failed).length,
    phases: job.phases.map((phase, i) => ({
      number: i + 1,
      name: phase.name,
      kind: phase.kind,
      line: phaseLine(phase.events),
    })),
    did_it_work: { answer: verdict.answer, line: clip(verdict.line) },
    still_open: pointTexts(open),
    went_well: pointTexts(well(focused)),
    went_wrong: pointTexts(wrong(focused)),
    to_improve: improvementsOf(scopedPhases(view.job, focused)),
    compared_with_earlier_jobs: comparedWithEarlier(view),
    ...(filtered && { filters: { roles_hidden: [...view.hidden], picked: view.picked.size, search: view.query } }),
  };
}

export function phaseReport(view: JobView, n: number) {
  const phase = view.job.phases[n - 1];
  if (!phase) throw new Error(`no phase ${n}`);
  const shown = new Set(inView(view));
  const events = placed(view.job).filter((p) => p.phase === n && shown.has(p.event));
  return {
    number: n,
    name: phase.name,
    kind: phase.kind,
    line: phaseLine(phase.events),
    time: duration(span(events.map((p) => p.event))),
    events: capped(events.map(eventRow), PHASE_EVENT_LIMIT),
  };
}

export function findEvents(view: JobView, words: string[]) {
  const needles = words.map((w) => w.toLowerCase());
  const hits = placed(view.job).filter(({ event }) => {
    const text = haystack(event);
    return needles.every((w) => text.includes(w));
  });
  return {
    count: hits.length,
    events: hits.slice(0, FOUND_LIMIT).map(({ event, number, phase }) => ({
      number,
      phase,
      who: trackOf(event),
      title: clip(event.title),
      failed: event.failed,
    })),
  };
}

/** One named list of a figures answer; its rows are capped at GROUP_LIMIT, and `more` counts the rest. */
interface Group {
  of: string;
  rows: Row[];
  more: number;
}

type Cost = Parameters<typeof costText>[0];

function group(of: string, rows: Row[]): Group {
  const { items, more } = capped(rows, GROUP_LIMIT);
  return { of, rows: items, more };
}

/** Rows of a costed list, the most costly first. */
function costRows(items: { label: string; cost: Cost }[]): Row[] {
  return [...items].sort((a, b) => (b.cost.known ?? 0) - (a.cost.known ?? 0)).map(({ label, cost }) => row(label, costText(cost)));
}

/** One row per role with a run that did not finish, as "<failed> of <runs of that role>", the most failed first. */
function didNotFinishRows(events: TraceEvent[]): Row[] {
  const runs = events.filter((e) => e.run);
  return tracksOf(runs)
    .map((role) => {
      const mine = runs.filter((e) => trackOf(e) === role);
      return { role, failed: mine.filter((e) => e.failed).length, total: mine.length };
    })
    .filter((r) => r.failed > 0)
    .sort((a, b) => b.failed - a.failed)
    .map((r) => row(r.role, `${r.failed} of ${r.total}`));
}

function figureGroups(view: JobView, topic: Topic, focused: TraceEvent[]): Group[] {
  const phases = scopedPhases(view.job, focused);
  switch (topic) {
    case 'time':
      return [
        group('phases', phaseTimes(phases).map((p) => row(p.name, `${duration(p.total)}, working ${duration(p.working)}`))),
        group('pause', [row('longest pause', duration(longestPause(focused).ms))]),
      ];
    case 'cost':
      return [
        group('phases', costRows(phases.map((p) => ({ label: p.name, cost: costOf(p.events) })))),
        group('roles', costRows(tracksOf(focused).map((t) => ({ label: t, cost: costOf(focused.filter((e) => trackOf(e) === t)) })))),
        group('models', costRows(modelRows(focused).map((m) => ({ label: m.model, cost: { known: m.cost, unknown: m.unknown } })))),
      ];
    case 'reviews':
      return [
        group('rounds', reviewRounds(phases).map((r) => {
          const { high, medium, low } = r.severity;
          return row(r.name, `${countOf(r.runs.length, 'run', 'runs')}, high ${high}, medium ${medium}, low ${low}`);
        })),
        group('outcomes', Object.entries(outcomes(focused)).map(([k, v]) => row(k, String(v)))),
      ];
    case 'files':
      return [group('files', fileTable(phases).rows.map((r) => {
        const edits = r.cells.reduce((sum, c) => sum + c.edits, 0);
        const objections = r.cells.reduce((sum, c) => sum + c.objections, 0);
        return row(r.file, `${edits} edits, ${objections} objections`);
      }))];
    case 'tools':
      return [
        group('tools', topTools(focused).map((t) => row(t.name, `${t.calls} calls, ${t.failed} failed`))),
        group('roles', workers(focused).map((w) => row(w.who, `${w.calls} calls, ${w.failed} failed`))),
        group('checks', Object.entries(checkCounts(focused)).map(([k, v]) => row(k, String(v)))),
      ];
    case 'problems': {
      const numbers = new Map(placed(view.job).map((p) => [p.event, p.number]));
      return [
        group('did_not_finish', didNotFinishRows(focused)),
        group('events', focused.filter(isProblem).map((e) => {
          const number = `event ${numbers.get(e)}`;
          const outcome = e.run?.outcome;
          return row(`${trackOf(e)}: ${clip(e.title)}`, outcome ? `${number}, ${outcome}` : number);
        })),
        group('went_wrong', wrong(focused).map((p) => row('point', clip(p.text)))),
      ];
    }
    case 'nodes':
      return [
        group('nodes', nodeRows(focused).map((n) => row(n.key, [
          `${countOf(n.runs, 'run', 'runs')}`,
          `${n.finished} finished`,
          `cost ${costText(n.cost)}`,
          `lost ${costText(n.lost)}`,
          `${countOf(n.raised, 'objection raised', 'objections raised')}`,
          `${n.kept} right`,
        ].join(', ')))),
      ];
  }
}

export function figures(view: JobView, topic: Topic) {
  return { topic, groups: figureGroups(view, topic, inView(view)) };
}
