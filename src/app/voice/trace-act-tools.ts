import type { TraceEvent, TraceJob, TraceText } from '../../core/trace';
import { redact } from '../../core/redact';
import type { TraceJobSummary } from '../../server/trace-db.ts';
import { norm, score } from './commands';
import { str, tool, type ToolDef } from './tools';
import { overview, promptOf, toolNumberOf, type JobView } from './trace-report';
import { runTraceAction, type TraceAction } from '../trace/keys';
import { openedOf } from '../trace/opened';
import { NO_SCOPE, selectGroups } from '../trace/scope';
import { shownEvents } from '../trace/selectors';
import { textOf } from '../trace/texts';
import { useTrace } from '../trace/store';
import { eventsOf, toolsOf, tracksOf } from '../trace/view';
import { jobLabel } from '../trace/words';

type Args = Record<string, unknown>;

export const NO_JOB = 'No job is open. Call trace_jobs to list the jobs, or open one in the Trace space.';
export const out = (value: unknown) => JSON.stringify(value);
export const fail = (error: string) => out({ error });

const JOB_MATCH = 0.5;
const TEXT_LIMIT = 8000;
const TEXT_DAYS = 14;

const WHICH = ['prompt', 'report', 'output', 'tool_input', 'tool_output'] as const;
type Which = (typeof WHICH)[number];

const VIEW_DO = [
  'whole_job', 'next_event', 'previous_event', 'next_phase', 'previous_phase', 'next_problem',
  'replay', 'pause', 'show_phases', 'only_roles', 'all_roles', 'search', 'back',
] as const;
type ViewDo = (typeof VIEW_DO)[number];

const TRACE_ACTION: Partial<Record<ViewDo, TraceAction>> = {
  whole_job: 'whole',
  next_event: 'nextEvent',
  previous_event: 'prevEvent',
  next_phase: 'nextPhase',
  previous_phase: 'prevPhase',
  next_problem: 'nextProblem',
  back: 'back',
};

export const ACT_TOOLS: ToolDef[] = [
  tool('trace_open_job', 'Open a recorded job in Trace, by its number from trace_jobs, its name or its issue number. Says what is open.', {
    job: str('Job number from trace_jobs, the job name, or its issue number ("529").'),
  }, ['job']),
  tool('trace_view', 'Move or filter the Trace view of the open job. do: whole_job; next_event or previous_event; next_phase or previous_phase; next_problem; replay or pause; show_phases (from phase to to_phase); only_roles (keep the named roles visible, hide the others); all_roles; search (words); back. Answers with what is now in view.', {
    do: { type: 'string', enum: [...VIEW_DO] },
    phase: str('Phase number (1 = first) or its name, for show_phases.'),
    to_phase: str('Last phase for show_phases. Omit to show one phase.'),
    roles: { type: 'array', items: { type: 'string' }, description: 'Role names to keep visible, for only_roles.' },
    words: str('Words to search the events for, for search.'),
  }, ['do']),
  tool('trace_text', 'The text of an event: its prompt, report, output, or one tool call\'s input or output, cut after 8000 characters. Only when the user asks to hear, read or explain that text.', {
    event: { type: 'integer', description: 'Event number from trace_phase or trace_find. Omit for the event open now.' },
    which: { type: 'string', enum: [...WHICH] },
    tool: { type: 'integer', description: 'Tool call number in the event, for tool_input or tool_output.' },
  }, ['which']),
];

/** The 1-based phase a number or a spoken name refers to, or undefined when no phase is close enough. */
export function phaseOf(job: TraceJob, ref: unknown): number | undefined {
  const n = Number(ref);
  if (Number.isInteger(n)) return n >= 1 && n <= job.phases.length ? n : undefined;
  const phase = bestMatch(job.phases, (p) => p.name, ref);
  return phase ? job.phases.indexOf(phase) + 1 : undefined;
}

/** The open event's number (1-based, job order), or undefined when none is open. */
export function eventNumber(job: TraceJob, id: string | undefined): number | undefined {
  const at = eventsOf(job).findIndex((e) => e.id === id);
  return at < 0 ? undefined : at + 1;
}

export function viewOf(job: TraceJob): JobView {
  const s = useTrace.getState();
  return { job, range: s.range, hidden: s.hidden, picked: s.picked, query: s.query, phase: s.phase, event: s.event, call: s.call };
}

/** What the Trace space shows now, for the screen line the agent reads. */
export function traceScreen() {
  const { space, job, phase, event } = useTrace.getState();
  return {
    workspace: space,
    job: job ? (job.title ?? job.id) : null,
    phase: job && phase !== undefined ? phase + 1 : null,
    event: job ? (eventNumber(job, event) ?? null) : null,
    in_view: job ? overview(viewOf(job)).in_view : null,
  };
}

/** Runs one Trace act tool call; always returns JSON text, errors included. */
export async function runTraceActTool(name: string, args: Args): Promise<string> {
  if (name === 'trace_open_job') return openJob(args.job);
  const { job } = useTrace.getState();
  if (!job) return fail(NO_JOB);
  try {
    return name === 'trace_text' ? await traceText(job, args) : traceView(job, args);
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }
}

/** The entry closest to a reference: the best word match on its label, if one is close enough. */
function bestMatch<T>(items: T[], label: (item: T) => string, ref: unknown): T | undefined {
  const words = norm(String(ref)).split(' ').filter(Boolean);
  let best: T | undefined;
  let bestScore = 0;
  for (const item of items) {
    const s = score(words, label(item));
    if (s > bestScore) [best, bestScore] = [item, s];
  }
  return bestScore >= JOB_MATCH ? best : undefined;
}

/** The issue number a reference names: "529" or "#529". */
const issueOf = (ref: unknown) => String(ref).replace(/^#/, '');

/** A job by its issue number, else its number from trace_jobs, else words from its label. */
function jobOf(jobs: TraceJobSummary[], ref: unknown): TraceJobSummary | undefined {
  const byIssue = jobs.find((j) => j.job === issueOf(ref));
  if (byIssue) return byIssue;
  const n = Number(ref);
  if (Number.isInteger(n) && n >= 1 && n <= jobs.length) return jobs[n - 1];
  return bestMatch(jobs, jobLabel, ref);
}

/** The jobs the Trace panel offers for the tower on screen: its own, then other projects', then its opened files. */
export async function jobsHere() {
  const known = useTrace.getState().jobs;
  const jobs = known.length ? known : await useTrace.getState().refresh();
  const { opened, scope } = useTrace.getState();
  return selectGroups(jobs, opened, scope ?? NO_SCOPE);
}

function openedScreen(job: TraceJob): string {
  return out({ opened: jobLabel(job), ...traceScreen() });
}

async function openJob(ref: unknown): Promise<string> {
  const { own, others, imported } = await jobsHere();
  const s = useTrace.getState();
  const found = jobOf([...own, ...others], ref);
  if (found) {
    await s.open(found);
    const job = useTrace.getState().job;
    if (!job) return fail(`${jobLabel(found)} could not be opened`);
    return openedScreen(job);
  }
  const file = bestMatch(imported, (o) => o.job.title ?? '', ref);
  if (file) {
    s.showOpened(file);
    return openedScreen(file.job);
  }
  const elsewhere = s.jobs.find((j) => j.tower && j.job === issueOf(ref));
  if (elsewhere) {
    return fail(`job ${jobLabel(elsewhere)} belongs to the tower ${elsewhere.tower}: open that tower first with open_project`);
  }
  return fail(`no job "${String(ref)}". Call trace_jobs to list the jobs.`);
}

function traceView(job: TraceJob, args: Args): string {
  const s = useTrace.getState();
  switch (args.do) {
    case 'whole_job': s.showWhole(); break;
    case 'replay': useTrace.setState({ playing: true }); break;
    case 'pause': useTrace.setState({ playing: false }); break;
    case 'all_roles': useTrace.setState({ hidden: new Set() }); break;
    case 'search': s.search(String(args.words ?? '')); break;
    case 'show_phases': showPhases(job, args); break;
    case 'only_roles': {
      const err = onlyRoles(job, args.roles);
      if (err) return fail(err);
      break;
    }
    default: {
      const action = TRACE_ACTION[args.do as ViewDo];
      if (!action) return fail(`unknown view "${String(args.do)}"`);
      runTraceAction(action);
    }
  }
  return out(viewNow());
}

function showPhases(job: TraceJob, args: Args): void {
  const from = phaseOf(job, args.phase);
  const to = phaseOf(job, args.to_phase ?? args.phase);
  if (from === undefined || to === undefined) throw new Error('show_phases needs phases that exist: see trace_overview');
  if (to < from) throw new Error(`show_phases needs to_phase at or after phase: ${job.phases[to - 1].name} comes before ${job.phases[from - 1].name}`);
  useTrace.getState().showPhase(from - 1, false);
  if (to > from) useTrace.getState().showPhase(to - 1, true);
}

/** Keeps the named roles on screen; returns an error, and changes nothing, when a name is not a role of the job. */
function onlyRoles(job: TraceJob, roles: unknown): string | undefined {
  const tracks = tracksOf(eventsOf(job));
  const wanted = Array.isArray(roles) ? roles : [];
  const keep = wanted.map((role) => bestMatch(tracks, (t) => t, role)).filter((t) => t !== undefined);
  if (wanted.length === 0 || keep.length < wanted.length) {
    return `Name the roles to show; the roles of this job are ${tracks.join(', ')}.`;
  }
  useTrace.setState({ hidden: new Set(tracks.filter((t) => !keep.includes(t))) });
  return undefined;
}

/** What the view shows now: the screen line, the time range as dates, and the filters. */
function viewNow() {
  const s = useTrace.getState();
  const shown = shownEvents(s.job!, s.range, s.hidden);
  const range = shown.length
    ? { from: new Date(Math.min(...shown.map((e) => e.start))).toISOString(), to: new Date(Math.max(...shown.map((e) => e.end))).toISOString() }
    : null;
  return { ...traceScreen(), range, filters: { roles_hidden: [...s.hidden], picked: s.picked.size, search: s.query } };
}

function textRefOf(event: TraceEvent, which: Which, call: number | undefined): TraceText | undefined {
  const run = event.run;
  const step = call === undefined ? undefined : toolsOf(event)[call - 1];
  switch (which) {
    case 'prompt': return promptOf(run);
    case 'report': return run?.report;
    case 'output': return event.text;
    case 'tool_input': return step?.input;
    case 'tool_output': return step?.output;
  }
}

async function traceText(job: TraceJob, args: Args): Promise<string> {
  const s = useTrace.getState();
  const n = args.event === undefined ? eventNumber(job, s.event) : Number(args.event);
  const event = n === undefined ? undefined : eventsOf(job)[n - 1];
  if (n === undefined || !event) return fail('No event is open. Give the event number, or open an event first.');
  const which = args.which as Which;
  const openTool = args.event === undefined && s.event === event.id ? toolNumberOf(event, s.call) : undefined;
  const tool = args.tool === undefined ? openTool : Number(args.tool);
  const ref = textRefOf(event, which, tool);
  if (ref === undefined) return fail(`This event has no ${which}.`);
  const text = openedOf(s.opened, job)?.texts[ref.hash] ?? (await textOf(ref.hash));
  if (text === undefined) return fail(`The ${which} is gone: texts are kept ${TEXT_DAYS} days.`);
  const shown = redact(text);
  return out({ event: n, which, text: shown.slice(0, TEXT_LIMIT), truncated: shown.length > TEXT_LIMIT });
}
