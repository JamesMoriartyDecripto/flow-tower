import type { TraceJob } from '../../core/trace';
import { str, tool, type ToolDef } from './tools';
import { eventReport, figures, findEvents, overview, phaseReport } from './trace-report';
import { ACT_TOOLS, eventNumber, fail, NO_JOB, out, phaseOf, runTraceActTool, viewOf } from './trace-act-tools';
import { jobLabel } from '../trace/words';
import { useTrace } from '../trace/store';
import { eventsOf } from '../trace/view';

type Args = Record<string, unknown>;

const TOPICS = ['time', 'cost', 'reviews', 'files', 'tools', 'problems'] as const;
type Topic = (typeof TOPICS)[number];

function isTopic(value: unknown): value is Topic {
  return TOPICS.some((t) => t === value);
}

const PHASE_REF = str('Phase number (1 = first) or its name, as the user says it ("the review phase").');

export const TRACE_TOOLS: ToolDef[] = [
  tool('trace_jobs', 'The recorded jobs, numbered from 1, newest first, with their runs and cost, and the files opened in this page. Use it to find which job to talk about.'),
  tool('trace_overview', 'The job open in Trace: its phases, cost, time, objections and remarks, for the whole job or the part on screen. Use it to explain a job as a whole.'),
  tool('trace_phase', 'One phase of the open job: its events in order, with time and cost. Shows that phase on screen. Use it when the user names a phase or asks what happened in one.', { phase: PHASE_REF }, ['phase']),
  tool('trace_event', 'One event of the open job: its phase, who ran it, model, outcome, verdict, tools, files and objections. Opens it on screen. Use it for "that run" or a given event number.', { event: { type: 'integer', description: 'Event number from trace_phase or trace_find. Omit for the event open now.' } }),
  tool('trace_find', 'Find events of the open job by words in their title, who, files, tools or objections, and list them. Use it to locate a run before opening it.', { words: str('Words that must all appear.') }, ['words']),
  tool('trace_figures', 'Numbers for the open job by topic: time (per phase, longest pause), cost (per phase, per agent, per model), reviews (rounds and outcomes), files (edits and objections), tools (calls and failures), or problems (events that failed or were objected to). Use it for "how much", "how long" or "which".', {
    topic: { type: 'string', enum: [...TOPICS] },
  }, ['topic']),
  ...ACT_TOOLS,
];

const ACT_NAMES = new Set(ACT_TOOLS.map((t) => t.function.name));

/** Runs one Trace tool call; always returns JSON text, errors included, so the model can recover. */
export async function runTraceTool(name: string, args: Args): Promise<string> {
  if (ACT_NAMES.has(name)) return runTraceActTool(name, args);
  if (name === 'trace_jobs') {
    const s = useTrace.getState();
    const jobs = s.jobs.length ? s.jobs : await s.refresh();
    return out({
      jobs: jobs.map((j, i) => ({ number: i + 1, label: jobLabel(j), start: j.start, runs: j.runs, cost: j.cost, failed: j.failed })),
      opened: s.opened.map((o) => ({ id: o.job.id, title: o.job.title ?? null, from: o.from })),
    });
  }
  const { job } = useTrace.getState();
  if (!job) return fail(NO_JOB);
  try {
    return runOnJob(name, job, args);
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }
}

function runOnJob(name: string, job: TraceJob, args: Args): string {
  const s = useTrace.getState();
  switch (name) {
    case 'trace_overview':
      return out(overview(viewOf(job)));
    case 'trace_phase': {
      const n = phaseOf(job, args.phase);
      if (n === undefined) {
        const names = job.phases.map((p, i) => `${i + 1} ${p.name}`).join(', ');
        return fail(`no phase "${String(args.phase)}". Phases: ${names}.`);
      }
      s.showPhase(n - 1, false);
      return out(phaseReport(viewOf(job), n));
    }
    case 'trace_event': {
      const n = args.event === undefined ? eventNumber(job, s.event) : Number(args.event);
      if (n === undefined) return fail('No event is open. Give the event number, or open an event first.');
      const id = eventsOf(job)[n - 1]?.id;
      if (id === undefined) return fail(`no event ${n}`);
      s.openEvent(id);
      return out(eventReport(viewOf(job), n));
    }
    case 'trace_find': {
      const words = String(args.words ?? '').split(/\s+/).filter(Boolean);
      if (!words.length) return fail('Give the words to find.');
      return out(findEvents(viewOf(job), words));
    }
    case 'trace_figures':
      if (!isTopic(args.topic)) return fail(`no topic "${String(args.topic)}". Topics: ${TOPICS.join(', ')}.`);
      return out(figures(viewOf(job), args.topic));
    default:
      return fail(`unknown trace tool ${name}`);
  }
}
