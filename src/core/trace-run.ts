import type { TraceEvent, TraceEventRow, TraceFinding, TraceRun, TraceRunRow, TraceStep, TraceText } from './trace';

const EDIT_TOOLS = new Set(['edit_file', 'write_file', 'delete_file']);

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined);

/** A missing or unknown severity counts as high, as gate.mjs does. */
function severityOf(text: string | undefined): TraceFinding['severity'] {
  const t = (text ?? '').toLowerCase();
  if (t.includes('med')) return 'medium';
  if (t.includes('low')) return 'low';
  return 'high';
}

/** A run that never recorded an end is still running for an hour after its last event, then counts as failed. */
const STALE_MS = 3_600_000;

function textOrUndefined(v: TraceText | null): TraceText | undefined {
  return v ?? undefined;
}

function limitedOf(finishReason: string | undefined): boolean | undefined {
  return finishReason === undefined ? undefined : finishReason === 'length';
}

function toneOf(data: Record<string, unknown>, name: string): TraceStep['tone'] {
  const told = str(data.tone);
  if (told === 'edit' || told === 'check' || told === 'read') return told;
  return EDIT_TOOLS.has(name) ? 'edit' : name === 'run' ? 'check' : 'read';
}

function stepOf(e: TraceEventRow): TraceStep {
  const data = isObject(e.data) ? e.data : {};
  const isCall = e.kind === 'call';
  const name = e.name ?? '';
  const tone = toneOf(data, name);
  const usage = isCall
    ? {
        inputTokens: num(data.promptTokens),
        cachedTokens: num(data.cachedTokens),
        outputTokens: num(data.outputTokens),
        limited: limitedOf(str(data.finishReason)),
      }
    : {};
  return {
    ...usage,
    kind: isCall ? 'call' : 'tool',
    name,
    target: str(data.target),
    failed: e.status === 'error',
    start: e.started,
    end: e.ended,
    tone,
    cost: num(data.cost),
    cut: data.cut === true,
    input: textOrUndefined(e.input),
    output: textOrUndefined(e.output),
  };
}

/** Builds the job view of one run from its finding, report and step rows. */
function runOf(row: TraceRunRow, events: TraceEventRow[]): { run: TraceRun; end: number } {
  const steps = events.filter((e) => e.kind === 'call' || e.kind === 'tool').map(stepOf);
  const inputs = events
    .filter((e) => e.kind === 'input' && e.name !== null && e.input !== null)
    .map((e) => ({ name: e.name ?? '', text: e.input as TraceText }));
  const findings: TraceFinding[] = events
    .filter((e) => e.kind === 'finding')
    .map((e) => {
      const data = isObject(e.data) ? e.data : {};
      return {
        id: e.id,
        severity: severityOf(str(data.severity)),
        file: str(data.file) ?? e.name ?? undefined,
        what: str(data.what) ?? '',
        why: str(data.why),
        fix: str(data.fix),
      };
    });
  const askedBy = events.some((e) => e.kind === 'input' && isObject(e.data) && e.data.who === 'person') ? 'person' : undefined;
  const report = events.find((e) => e.kind === 'report');
  const verdict = report && isObject(report.data) ? str(report.data.verdict) : undefined;
  const files = [...new Set(steps.filter((s) => s.tone === 'edit' && !s.failed && s.target !== undefined).map((s) => s.target as string))];
  const imported = events.find((e) => e.kind === 'import');
  const importedCalls = imported && isObject(imported.data) ? num(imported.data.calls) : undefined;
  const end = row.ended ?? Math.max(row.started, ...events.map((e) => e.ended));
  return {
    end,
    run: {
      agent: row.agent ?? '',
      model: row.model ?? undefined,
      node: row.node ?? undefined,
      outcome: row.outcome ?? undefined,
      cost: row.cost ?? undefined,
      inputTokens: row.promptTokens ?? undefined,
      cachedTokens: row.cachedTokens ?? undefined,
      outputTokens: row.outputTokens ?? undefined,
      calls: importedCalls ?? events.filter((e) => e.kind === 'call').length,
      rebuilt: imported !== undefined,
      askedBy,
      inputs,
      steps,
      files,
      verdict: verdict === 'approve' || verdict === 'changes' ? verdict : undefined,
      findings,
      report: report?.output ?? undefined,
    },
  };
}

export function runEvent(row: TraceRunRow, events: TraceEventRow[], now: number): TraceEvent {
  const { run, end } = runOf(row, events);
  const noEnd = row.outcome === null && row.ended === null;
  const stale = noEnd && now - end > STALE_MS;
  const failed = stale || (row.outcome !== null && row.outcome !== 'finish');
  return {
    id: row.id,
    phase: 0,
    who: 'model',
    kind: 'run',
    title: row.phase ? `${row.agent ?? ''}: ${row.phase}` : (row.agent ?? ''),
    start: row.started,
    end,
    failed,
    run: stale ? { ...run, outcome: 'no end recorded' } : run,
  };
}

function whoOf(data: Record<string, unknown>, kind: string): TraceEvent['who'] {
  if (data.who === 'person' || data.who === 'script') return data.who;
  return kind === 'decision' ? 'person' : 'script';
}

function decisionTitle(status: string | null): string | undefined {
  switch (status) {
    case 'fixed':
      return 'Objection fixed';
    case 'dropped':
      return 'Objection dropped';
    case 'postponed':
      return 'Objection postponed';
    default:
      return undefined;
  }
}

function noteOf(e: TraceEventRow, data: Record<string, unknown>): string | undefined {
  if (e.kind === 'decision') return str(data.reason);
  if (e.kind === 'gate' && Array.isArray(data.reasons)) {
    return data.reasons.filter((r): r is string => typeof r === 'string').join('; ');
  }
  return str(data.note);
}

function titleOf(e: TraceEventRow): string {
  return (e.kind === 'decision' ? decisionTitle(e.status) : undefined) ?? e.name ?? e.kind;
}

export function plainEvent(e: TraceEventRow): TraceEvent {
  const data = isObject(e.data) ? e.data : {};
  const url = str(data.url);
  return {
    id: e.id,
    phase: 0,
    who: whoOf(data, e.kind),
    kind: e.kind,
    title: titleOf(e),
    start: e.started,
    end: e.ended,
    failed: e.status === 'error',
    step: str(data.step),
    commit: str(data.commit),
    text: textOrUndefined(e.output),
    note: noteOf(e, data),
    url: url && /^https?:\/\//.test(url) ? url : undefined,
  };
}
