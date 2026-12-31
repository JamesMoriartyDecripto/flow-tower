import type { TraceEvent, TraceEventRow, TraceFinding, TraceJob, TracePhase, TraceRunRow } from './trace';
import type { Stage } from './trace-stage.ts';
import { isObject, plainEvent, runEvent, str } from './trace-run.ts';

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
  const data = isObject(d.data) ? d.data : {};
  return { ...f, outcome: outcomeOf(d.status), reason: str(data.reason), commit: str(data.commit) };
}

function withDecisions(ev: TraceEvent, decided: Map<string, TraceEventRow>): TraceEvent {
  const run = ev.run;
  if (!run) return ev;
  return { ...ev, run: { ...run, findings: run.findings.map((f) => decide(f, decided.get(f.id))) } };
}

function kindOf(ev: TraceEvent, worked: boolean, stage: Stage | undefined): PhaseKind | undefined {
  const run = ev.run;
  if (run) {
    if (run.verdict !== undefined || run.findings.length > 0) return 'review';
    if (stage === 'plan' && worked) return 'work';
    return stage ?? 'work';
  }
  return WORK_ROWS.has(ev.kind) ? 'work' : undefined;
}

function groupPhases(sorted: TraceEvent[], stages: Map<string, Stage | undefined>): Group[] {
  const groups: Group[] = [];
  let worked = false;
  for (const ev of sorted) {
    const kind = kindOf(ev, worked, stages.get(ev.id));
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

/** The largest tower id among the rows that have one, or undefined when none has. */
function towerOf(rows: { tower: string | null }[]): string | undefined {
  return rows.reduce<string | undefined>((max, { tower }) => (tower !== null && (max === undefined || tower > max) ? tower : max), undefined);
}

function titleOf(events: TraceEventRow[]): string | undefined {
  const sorted = [...events].sort((a, b) => a.started - b.started);
  const issue = sorted.find((e) => e.kind === 'issue');
  const commit = sorted.find((e) => e.kind === 'commit' && e.name !== null);
  const issueTitle = issue && isObject(issue.data) ? str(issue.data.title) : undefined;
  return issueTitle ?? commit?.name?.replace(STEP_SUFFIX, '');
}

/**
 * Builds the job view from its run and event rows. Rows of a run that is not in `runs` are skipped.
 * `stageOf` gives a run's stage from its tower and node; a run without one is work, or a review when it has a verdict.
 */
export function buildJob(key: Key, runs: TraceRunRow[], events: TraceEventRow[], stageOf: (tower: string | null, node: string | null) => Stage | undefined = () => undefined): TraceJob {
  const decided = latestDecisions(events);
  const stages = new Map(runs.map((row) => [row.id, stageOf(row.tower, row.node)] as const));
  const byStart = (a: TraceEvent, b: TraceEvent) => a.start - b.start || a.id.localeCompare(b.id);
  const now = Date.now();
  const runEvents = runs
    .map((row) => withDecisions(runEvent(row, events.filter((e) => e.runId === row.id), now), decided))
    .sort(byStart);
  const plain = events.filter((e) => e.runId === null).map(plainEvent);
  return {
    id: idOf(key),
    source: key.source,
    project: key.project ?? undefined,
    job: key.job ?? undefined,
    title: titleOf(events),
    tower: towerOf(runs) ?? towerOf(events),
    phases: phasesOf(groupPhases([...runEvents, ...plain].sort(byStart), stages)),
  };
}
