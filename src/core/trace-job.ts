import type { TraceEvent, TraceEventRow, TraceFinding, TraceJob, TracePhase, TraceRunRow } from './trace';
import { plainEvent, runEvent } from './trace-run';

const REVIEW_AGENTS = new Set(['reviewer', 'security', 'verifier', 'tester']);
const PLAN_AGENTS = new Set(['triage', 'architect', 'researcher']);
const WORK_ROWS = new Set(['check', 'commit']);
const STEP_SUFFIX = /, step .* \(#\d+\)$/;

interface Key {
  source: string;
  project: string | null;
  job: string | null;
}

type PhaseKind = TracePhase['kind'];

interface Group {
  kind: PhaseKind;
  events: TraceEvent[];
}

function textField(data: unknown, key: string): string | undefined {
  const v = typeof data === 'object' && data !== null ? Reflect.get(data, key) : undefined;
  return typeof v === 'string' ? v : undefined;
}

function outcomeOf(status: string | null): TraceFinding['outcome'] {
  return status === 'fixed' || status === 'dropped' || status === 'postponed' ? status : undefined;
}

function latestDecisions(events: TraceEventRow[]): Map<string, TraceEventRow> {
  const latest = new Map<string, TraceEventRow>();
  for (const e of [...events].sort((a, b) => a.started - b.started)) {
    if (e.kind === 'decision' && e.name !== null) latest.set(e.name, e);
  }
  return latest;
}

function decide(f: TraceFinding, d: TraceEventRow | undefined): TraceFinding {
  if (!d) return f;
  return { ...f, outcome: outcomeOf(d.status), reason: textField(d.data, 'reason'), commit: textField(d.data, 'commit') };
}

function withDecisions(ev: TraceEvent, decided: Map<string, TraceEventRow>): TraceEvent {
  const run = ev.run;
  if (!run) return ev;
  return { ...ev, run: { ...run, findings: run.findings.map((f) => decide(f, decided.get(f.id))) } };
}

function sameFile(a: string, b: string): boolean {
  const x = a.replace(/:\d+$/, '');
  const y = b.replace(/:\d+$/, '');
  return x === y || x.endsWith(`/${y}`) || y.endsWith(`/${x}`);
}

function laterOf(f: TraceFinding, ev: TraceEvent, sorted: TraceEvent[]): string | undefined {
  const file = f.file;
  if (file === undefined) return undefined;
  return sorted.find((s) => s !== ev && s.run !== undefined && s.start >= ev.end && s.run.files.some((x) => sameFile(x, file)))?.id;
}

function withLater(ev: TraceEvent, sorted: TraceEvent[]): TraceEvent {
  const run = ev.run;
  if (!run) return ev;
  return { ...ev, run: { ...run, findings: run.findings.map((f) => ({ ...f, laterEvent: laterOf(f, ev, sorted) })) } };
}

function kindOf(ev: TraceEvent, worked: boolean): PhaseKind | undefined {
  const run = ev.run;
  if (run) {
    if (run.verdict !== undefined || run.findings.length > 0 || REVIEW_AGENTS.has(run.agent)) return 'review';
    if (PLAN_AGENTS.has(run.agent) && !worked) return 'plan';
    return 'work';
  }
  return WORK_ROWS.has(ev.kind) ? 'work' : undefined;
}

function groupPhases(sorted: TraceEvent[]): Group[] {
  const groups: Group[] = [];
  let worked = false;
  for (const ev of sorted) {
    const kind = kindOf(ev, worked);
    if (kind === 'work' || kind === 'review') worked = true;
    const open = groups.at(-1);
    if (open && (kind === undefined || kind === open.kind)) open.events.push(ev);
    else groups.push({ kind: kind ?? 'plan', events: [ev] });
  }
  return groups;
}

function phasesOf(groups: Group[]): TracePhase[] {
  let reviews = 0;
  return groups.map((g, index) => {
    let name = 'Plan';
    if (g.kind === 'review') {
      reviews += 1;
      name = `Review ${reviews}`;
    } else if (g.kind === 'work') {
      name = reviews === 0 ? 'Build' : `Fix ${reviews}`;
    }
    return { name, kind: g.kind, events: g.events.map((e) => ({ ...e, phase: index })) };
  });
}

function idOf(key: Key): string {
  const parts = [key.project, key.job ? `#${key.job}` : null].filter((p): p is string => p !== null);
  return parts.length > 0 ? parts.join(' ') : key.source;
}

function titleOf(events: TraceEventRow[]): string | undefined {
  const sorted = [...events].sort((a, b) => a.started - b.started);
  const issue = sorted.find((e) => e.kind === 'issue');
  const commit = sorted.find((e) => e.kind === 'commit' && e.name !== null && !STEP_SUFFIX.test(e.name));
  return (issue ? textField(issue.data, 'title') : undefined) ?? commit?.name ?? undefined;
}

/** Builds the job view from its run and event rows. Rows of a run that is not in `runs` are skipped. */
export function buildJob(key: Key, runs: TraceRunRow[], events: TraceEventRow[]): TraceJob {
  const decided = latestDecisions(events);
  const byStart = (a: TraceEvent, b: TraceEvent) => a.start - b.start || a.id.localeCompare(b.id);
  const runEvents = runs
    .map((row) => withDecisions(runEvent(row, events.filter((e) => e.runId === row.id)), decided))
    .sort(byStart);
  const withLaterRuns = runEvents.map((ev) => withLater(ev, runEvents));
  const plain = events.filter((e) => e.runId === null).map(plainEvent);
  return {
    id: idOf(key),
    source: key.source,
    project: key.project ?? undefined,
    job: key.job ?? undefined,
    title: titleOf(events),
    phases: phasesOf(groupPhases([...withLaterRuns, ...plain].sort(byStart))),
  };
}
