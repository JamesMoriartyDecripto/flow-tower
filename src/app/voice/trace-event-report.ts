import type { TraceEvent, TraceFinding } from '../../core/trace';
import { costOf, toneCounts } from '../trace/stats';
import { clock, duration } from '../trace/time';
import { toolsOf, trackOf } from '../trace/view';
import { costText, outcomeLine } from '../trace/words';
import { capped, clip, placed, promptOf, toolNumberOf, type JobView } from './trace-report';

const LIST_LIMIT = 12;
const DETAIL_LIMIT = 40;
const DETAIL_TEXT_LIMIT = 600;

function dropEmpty<T extends Record<string, unknown>>(fields: T): T {
  return Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)) as T;
}

function objectionOf(f: TraceFinding) {
  return dropEmpty({
    severity: f.severity,
    file: f.file ?? null,
    what: clip(f.what, DETAIL_TEXT_LIMIT),
    outcome: outcomeLine(f),
    why: f.why === undefined ? undefined : clip(f.why, DETAIL_TEXT_LIMIT),
    fix: f.fix === undefined ? undefined : clip(f.fix, DETAIL_TEXT_LIMIT),
    reason: f.reason === undefined ? undefined : clip(f.reason, DETAIL_TEXT_LIMIT),
    commit: f.commit,
  });
}

function callTimes(event: TraceEvent, call: { start: number; end: number }) {
  if (event.run?.rebuilt) return {};
  return { at: clock(call.start, event.start), took: duration(call.end - call.start) };
}

function toolCalls(event: TraceEvent) {
  const calls = toolsOf(event).map((s, i) => ({ number: i + 1, s }));
  const shown = calls.filter(({ s }, i) => i < DETAIL_LIMIT || s.failed);
  return {
    items: shown.map(({ number, s }) => dropEmpty({
      number,
      name: s.name,
      target: s.target ?? null,
      failed: s.failed,
      ...callTimes(event, s),
      request: s.input !== undefined,
      answer: s.output !== undefined,
    })),
    more: calls.length - shown.length,
  };
}

function openCallOf(view: JobView, event: TraceEvent) {
  if (view.call === undefined || !event.run) return undefined;
  const step = event.run.steps[view.call];
  if (!step) return undefined;
  const number = toolNumberOf(event, view.call);
  return dropEmpty({
    call: number ?? 'model call',
    name: step.name,
    target: step.target,
    failed: step.failed,
    ...callTimes(event, step),
    request: step.input !== undefined,
    answer: step.output !== undefined,
  });
}

/** One event in full, numbered over the whole job; the open call, when one of this event's, is named. */
export function eventReport(view: JobView, n: number) {
  const place = placed(view.job)[n - 1];
  if (!place) throw new Error(`no event ${n}`);
  const { event, phase } = place;
  const run = event.run;
  const output = event.text !== undefined || (run?.steps.some((s) => s.output !== undefined) ?? false);
  const isOpen = view.event === event.id;
  return dropEmpty({
    number: n,
    phase: view.job.phases[phase - 1].name,
    title: clip(event.title, DETAIL_TEXT_LIMIT),
    kind: event.kind,
    who: trackOf(event),
    started: clock(event.start),
    ended: clock(event.end, event.start),
    time: duration(event.end - event.start),
    cost: costText(costOf([event])),
    step: event.step,
    commit: event.commit,
    url: event.url,
    failed: event.failed,
    model: run?.model ?? null,
    outcome: run?.outcome ?? null,
    verdict: run?.verdict ?? null,
    tokens: run ? dropEmpty({ in: run.inputTokens, cached: run.cachedTokens, out: run.outputTokens }) : undefined,
    model_calls: run?.calls,
    rebuilt: run?.rebuilt ? 'the times of its single calls are not recorded' : undefined,
    note: event.note ? clip(event.note, DETAIL_TEXT_LIMIT) : null,
    tools: toolCalls(event),
    tool_counts: toneCounts([event]),
    files: capped(run?.files ?? [], LIST_LIMIT),
    objections: capped((run?.findings ?? []).map(objectionOf), LIST_LIMIT),
    texts: {
      prompt: promptOf(run) !== undefined,
      report: run?.report !== undefined,
      output,
    },
    open_call: isOpen ? openCallOf(view, event) : undefined,
  });
}
