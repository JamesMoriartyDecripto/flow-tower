import type { TraceEvent, TraceJob } from '../../core/trace';
import { modelRows } from '../trace/costRows';
import { phaseTimes, reviewRounds } from '../trace/chartRows';
import { checkCounts, fileTable, topTools, workers } from '../trace/workRows';
import { focusedEvents, scopedPhases, shownEvents } from '../trace/selectors';
import { busy, costOf, longestPause, outcomes, remarks, span, toneCounts } from '../trace/stats';
import { duration } from '../trace/time';
import { eventsOf, isProblem, toolsOf, trackOf, tracksOf } from '../trace/view';
import { costText, countOf, jobLabel, outcomeLine, phaseLine } from '../trace/words';

export interface JobView {
  job: TraceJob;
  range: [number, number];
  hidden: Set<string>;
  picked: Set<string>;
  query: string;
  phase?: number;
  event?: string;
}

interface Placed {
  event: TraceEvent;
  number: number;
  phase: number;
}

interface Row {
  label: string;
  value: string;
}

type Topic = 'time' | 'cost' | 'reviews' | 'files' | 'tools' | 'problems';

const TEXT_LIMIT = 160;
const LIST_LIMIT = 12;
const PHASE_EVENT_LIMIT = 40;
const FOUND_LIMIT = 15;

function clip(text: string): string {
  return text.length > TEXT_LIMIT ? `${text.slice(0, TEXT_LIMIT - 1)}…` : text;
}

function capped<T>(items: T[], limit: number): { items: T[]; more: number } {
  return { items: items.slice(0, limit), more: Math.max(0, items.length - limit) };
}

/** Every event of the job with its number and its phase number, both counted from 1 in job order. */
function placed(job: TraceJob): Placed[] {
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

export function overview(view: JobView) {
  const { job } = view;
  const focused = inView(view);
  const filtered = view.hidden.size > 0 || view.picked.size > 0 || view.query !== '';
  return {
    job: jobLabel(job),
    title: job.title ?? null,
    in_view: focused.length === eventsOf(job).length ? 'the whole job' : 'a part',
    runs: focused.filter((e) => e.run).length,
    cost: costText(costOf(focused)),
    elapsed: duration(span(focused)),
    working: duration(busy(focused)),
    objections: outcomes(focused),
    did_not_finish: focused.filter((e) => e.run && e.failed).length,
    phases: job.phases.map((phase, i) => ({
      number: i + 1,
      name: phase.name,
      kind: phase.kind,
      line: phaseLine(phase.events),
    })),
    remarks: remarks(scopedPhases(job, focused)).map((r) => clip(r.text)),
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

export function eventReport(view: JobView, n: number) {
  const place = placed(view.job)[n - 1];
  if (!place) throw new Error(`no event ${n}`);
  const { event, phase } = place;
  const run = event.run;
  const output = event.text !== undefined || (run?.steps.some((s) => s.output !== undefined) ?? false);
  return {
    number: n,
    phase: view.job.phases[phase - 1].name,
    title: clip(event.title),
    kind: event.kind,
    who: trackOf(event),
    time: duration(event.end - event.start),
    cost: costText(costOf([event])),
    model: run?.model ?? null,
    outcome: run?.outcome ?? null,
    verdict: run?.verdict ?? null,
    note: event.note ? clip(event.note) : null,
    tools: capped(
      toolsOf(event).map((s) => ({ name: s.name, target: s.target ?? null, failed: s.failed })),
      LIST_LIMIT,
    ),
    tool_counts: toneCounts([event]),
    files: capped(run?.files ?? [], LIST_LIMIT),
    objections: capped(
      (run?.findings ?? []).map((f) => ({
        severity: f.severity,
        file: f.file ?? null,
        what: clip(f.what),
        outcome: outcomeLine(f),
      })),
      LIST_LIMIT,
    ),
    texts: {
      prompt: run?.inputs.some((i) => i.name === 'prompt') ?? false,
      report: run?.report !== undefined,
      output,
    },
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

function figureRows(view: JobView, topic: Topic, focused: TraceEvent[]): Row[] {
  const phases = scopedPhases(view.job, focused);
  switch (topic) {
    case 'time':
      return [
        ...phaseTimes(phases).map((p) => row(p.name, `${duration(p.total)}, working ${duration(p.working)}`)),
        row('longest pause', duration(longestPause(focused).ms)),
      ];
    case 'cost':
      return [
        ...phases.map((p) => row(p.name, costText(costOf(p.events)))),
        ...tracksOf(focused).map((t) => row(t, costText(costOf(focused.filter((e) => trackOf(e) === t))))),
        ...modelRows(focused).map((m) => row(m.model, costText({ known: m.cost, unknown: m.unknown }))),
      ];
    case 'reviews':
      return [
        ...reviewRounds(phases).map((r) => {
          const { high, medium, low } = r.severity;
          return row(r.name, `${countOf(r.runs.length, 'run', 'runs')}, high ${high}, medium ${medium}, low ${low}`);
        }),
        ...Object.entries(outcomes(focused)).map(([k, v]) => row(k, String(v))),
      ];
    case 'files':
      return fileTable(phases).rows.map((r) => {
        const edits = r.cells.reduce((sum, c) => sum + c.edits, 0);
        const objections = r.cells.reduce((sum, c) => sum + c.objections, 0);
        return row(r.file, `${edits} edits, ${objections} objections`);
      });
    case 'tools':
      return [
        ...topTools(focused).map((t) => row(t.name, `${t.calls} calls, ${t.failed} failed`)),
        ...workers(focused).map((w) => row(w.who, `${w.calls} calls, ${w.failed} failed`)),
        ...Object.entries(checkCounts(focused)).map(([k, v]) => row(k, String(v))),
      ];
    case 'problems': {
      const numbers = new Map(placed(view.job).map((p) => [p.event, p.number]));
      return [
        ...focused.filter(isProblem).map((e) => row(clip(e.title), `event ${numbers.get(e)}`)),
        ...remarks(phases).map((r) => row('remark', clip(r.text))),
      ];
    }
  }
}

export function figures(view: JobView, topic: Topic) {
  return { topic, rows: capped(figureRows(view, topic, inView(view)), LIST_LIMIT) };
}
