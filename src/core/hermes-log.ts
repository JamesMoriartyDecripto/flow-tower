import { isObject } from './trace-run.ts';
import type { SessionLog, SessionTool, SessionTurn } from './session-log.ts';

/** A row of the `sessions` table of Hermes, with the columns the reader uses. */
export interface HermesSession {
  id: string;
  model: string | null;
  parent_session_id: string | null;
  title: string | null;
  cwd: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cache_read_tokens: number | null;
  cache_write_tokens: number | null;
  actual_cost_usd: number | null;
  started_at: number;
}

/** A row of the `messages` table of Hermes, with the columns the reader uses. Times are seconds. */
export interface HermesMessage {
  id: number;
  message_uid?: string | null;
  session_id: string;
  role: string;
  content: string | null;
  tool_call_id: string | null;
  tool_calls: string | null;
  timestamp: number;
  finish_reason: string | null;
  display_kind: string | null;
  _compressed_summary: number | null;
}

interface ToolCall {
  id: string;
  name: string;
  input: unknown;
  started: number;
}

interface OpenTurn {
  turn: SessionTurn;
  calls: ToolCall[];
}

interface Result {
  ended: number;
  output?: string;
  failed: boolean;
}

interface RawCall {
  id: string;
  name: string;
  arguments: string;
}

export const toMillis = (seconds: number) => Math.round(seconds * 1000);

/**
 * Reads one Hermes session and its messages (in id order, compacted ones included) into a log.
 * Hermes writes a message again with the same `message_uid` when it shortens the context; only its first row is read.
 * Hidden rows and compaction summaries are skipped. Totals are given only when the session has one turn.
 */
export function readHermesSession(session: HermesSession, rows: HermesMessage[]): SessionLog {
  const messages = firstOfEachUid(rows.filter((row) => row.display_kind !== 'hidden' && row._compressed_summary !== 1));
  const results = resultsOf(messages);
  const callIds = new Set<string>();
  const open: OpenTurn[] = [];
  let current: OpenTurn | undefined;
  for (const row of messages) {
    const at = toMillis(row.timestamp);
    if (row.role === 'user' && (current === undefined || row.display_kind !== 'steer')) {
      current = { turn: openTurn(row, at), calls: [] };
      open.push(current);
      continue;
    }
    if (current === undefined) continue;
    if (row.role === 'user') current.turn.prompt += `\n\n${row.content ?? ''}`;
    else if (row.role === 'assistant') addRequest(current, session, row, at, callIds);
    current.turn.ended = at;
  }
  const turns = open.map((o) => closeTurn(o, results));
  return {
    title: session.title ?? undefined,
    cwd: session.cwd ?? undefined,
    turns: turns.length === 1 ? [{ ...turns[0], totals: totalsOf(session) }] : turns,
  };
}

function openTurn(row: HermesMessage, at: number): SessionTurn {
  return {
    started: at,
    ended: at,
    finished: false,
    prompt: row.content ?? '',
    origin: row.display_kind === null || row.display_kind === 'steer' ? 'human' : row.display_kind,
    requests: [],
    tools: [],
  };
}

function firstOfEachUid(rows: HermesMessage[]): HermesMessage[] {
  const seen = new Set<string>();
  const turnSeen = new Set<string>();
  return rows.filter((row) => {
    const uid = row.message_uid;
    if (uid) {
      if (seen.has(uid)) return false;
      seen.add(uid);
    }
    if (row.role === 'user' || row.role === 'assistant') {
      const key = `${row.role} ${row.timestamp}`;
      if (turnSeen.has(key)) return false;
      turnSeen.add(key);
    }
    return true;
  });
}

function addRequest(open: OpenTurn, session: HermesSession, row: HermesMessage, at: number, callIds: Set<string>) {
  open.turn.requests.push({
    id: String(row.id),
    model: session.model ?? undefined,
    started: open.turn.ended,
    ended: at,
    stopReason: row.finish_reason === 'tool_calls' ? 'tool_use' : (row.finish_reason ?? undefined),
    text: row.content || undefined,
  });
  for (const call of callsOf(row.tool_calls)) {
    if (callIds.has(call.id)) continue;
    callIds.add(call.id);
    open.calls.push({ id: call.id, name: call.name, input: argumentsOf(call.arguments), started: at });
  }
}

function resultsOf(messages: HermesMessage[]): Map<string, Result> {
  const results = new Map<string, Result>();
  for (const row of messages) {
    if (row.role !== 'tool' || row.tool_call_id === null || results.has(row.tool_call_id)) continue;
    results.set(row.tool_call_id, {
      ended: toMillis(row.timestamp),
      output: row.content ?? undefined,
      failed: failedOf(row.content),
    });
  }
  return results;
}

function closeTurn(open: OpenTurn, results: Map<string, Result>): SessionTurn {
  const last = open.turn.requests.at(-1);
  const finished = last?.stopReason === 'stop';
  return {
    ...open.turn,
    tools: open.calls.map((call) => toolOf(call, results)),
    finished,
    report: finished ? last?.text : undefined,
  };
}

function toolOf(call: ToolCall, results: Map<string, Result>): SessionTool {
  const result = results.get(call.id);
  return {
    id: call.id,
    name: call.name,
    input: call.input,
    started: call.started,
    ended: result?.ended ?? call.started,
    done: result !== undefined,
    failed: result?.failed ?? false,
    output: result?.output,
  };
}

function totalsOf(session: HermesSession): NonNullable<SessionTurn['totals']> {
  const cost = session.actual_cost_usd;
  const costPart = typeof cost === 'number' && cost > 0 ? { cost } : {};
  if (session.input_tokens === null || session.output_tokens === null || session.cache_read_tokens === null || session.cache_write_tokens === null) {
    return costPart;
  }
  const tokens = session.input_tokens + session.output_tokens + session.cache_read_tokens + session.cache_write_tokens;
  if (!tokens) return costPart;
  return {
    promptTokens: session.input_tokens + session.cache_read_tokens + session.cache_write_tokens,
    cachedTokens: session.cache_read_tokens,
    outputTokens: session.output_tokens,
    ...costPart,
  };
}

function failedOf(content: string | null): boolean {
  const parsed = parseJson(content);
  if (!isObject(parsed)) return false;
  const exit = parsed.exit_code;
  const error = parsed.error;
  return (typeof exit === 'number' && exit !== 0) || (typeof error === 'string' && error !== '');
}

function callsOf(text: string | null): RawCall[] {
  const parsed = parseJson(text);
  if (!Array.isArray(parsed)) return [];
  return parsed.flatMap((entry: unknown) => {
    const call = callOf(entry);
    return call ? [call] : [];
  });
}

function callOf(value: unknown): RawCall | undefined {
  if (!isObject(value) || !isObject(value.function)) return undefined;
  const { name, arguments: args } = value.function;
  if (typeof value.id !== 'string' || typeof name !== 'string' || typeof args !== 'string') return undefined;
  return { id: value.id, name, arguments: args };
}

function argumentsOf(text: string): unknown {
  const parsed = parseJson(text);
  return parsed === undefined ? text : parsed;
}

function parseJson(text: string | null): unknown {
  if (text === null) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}
