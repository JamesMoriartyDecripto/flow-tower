import { isObject, str } from './trace-run.ts';

/** The log of one Claude Code session or subagent, read by `readClaudeLog`. */
export interface ClaudeLog {
  title?: string;
  cwd?: string;
  turns: ClaudeTurn[];
}

/** A prompt and what Claude Code did for it, up to the next prompt. */
export interface ClaudeTurn {
  started: number;
  ended: number;
  finished: boolean;
  prompt: string;
  origin: string;
  requests: ClaudeRequest[];
  tools: ClaudeTool[];
  report?: string;
}

export interface ClaudeRequest {
  id: string;
  model?: string;
  started: number;
  ended: number;
  stopReason?: string;
  promptTokens: number;
  cachedTokens: number;
  outputTokens: number;
  text?: string;
}

export interface ClaudeTool {
  id: string;
  name: string;
  input: unknown;
  started: number;
  ended: number;
  done: boolean;
  failed: boolean;
  output?: string;
  agentId?: string;
}

type Raw = Record<string, unknown>;

interface Result {
  ended: number;
  failed: boolean;
  output?: string;
  agentId?: string;
}

interface Call {
  id: string;
  name: string;
  input: unknown;
  started: number;
}

interface OpenTurn {
  started: number;
  lastUser: number;
  lineEnd: number;
  prompt: string;
  origin: string;
  requests: Map<string, { request: ClaudeRequest; texts: string[] }>;
  calls: Call[];
}

/** Reads the JSON lines of a session log into turns. Lines it does not understand are skipped. */
export function readClaudeLog(text: string): ClaudeLog {
  const log: ClaudeLog = { turns: [] };
  const open: OpenTurn[] = [];
  const results = new Map<string, Result>();
  let current: OpenTurn | undefined;
  for (const line of parseLines(text)) {
    const cwd = str(line.cwd);
    if (cwd !== undefined) log.cwd ??= cwd;
    if (line.type === 'ai-title') {
      log.title = str(line.aiTitle) ?? log.title;
      continue;
    }
    if (line.type !== 'user' && line.type !== 'assistant') continue;
    const at = timeOf(line);
    const message = isObject(line.message) ? line.message : undefined;
    if (at === undefined || !message) continue;
    if (line.type === 'assistant' && str(message.id) === undefined) continue;
    const parts = partsOf(message.content);
    const prompt = line.type === 'user' ? promptOf(line, message.content, parts) : undefined;
    if (prompt && current && current.requests.size === 0) {
      current.prompt = `${current.prompt}\n\n${prompt.prompt}`;
      if (prompt.origin === 'human') current.origin = 'human';
    } else if (prompt) {
      current = { started: at, lastUser: at, lineEnd: at, ...prompt, requests: new Map(), calls: [] };
      open.push(current);
    }
    if (!current) continue;
    current.lineEnd = Math.max(current.lineEnd, at);
    if (line.type === 'assistant') addRequest(current, message, parts, at);
    else {
      current.lastUser = at;
      recordResults(results, line, parts, at);
    }
  }
  log.turns = open.map((turn) => toTurn(turn, results));
  return log;
}

function parseLines(text: string): Raw[] {
  return text.split('\n').flatMap((line) => {
    try {
      const value: unknown = JSON.parse(line);
      return isObject(value) ? [value] : [];
    } catch {
      return [];
    }
  });
}

function timeOf(line: Raw): number | undefined {
  const at = Date.parse(str(line.timestamp) ?? '');
  return Number.isNaN(at) ? undefined : at;
}

const count = (v: unknown) => (typeof v === 'number' ? v : 0);
const partsOf = (content: unknown): Raw[] => (Array.isArray(content) ? content.filter(isObject) : []);
const textsOf = (parts: Raw[]): string[] =>
  parts.filter((p) => p.type === 'text').map((p) => str(p.text)).filter((t): t is string => t !== undefined);

/** A text as the result of a tool call: images and other parts are shown by type, never by data. */
function outputOf(content: unknown): string | undefined {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return undefined;
  return partsOf(content)
    .map((p) => (p.type === 'text' ? (str(p.text) ?? '') : `[${str(p.type) ?? 'unknown'}]`))
    .join('\n');
}

function promptOf(line: Raw, content: unknown, parts: Raw[]): { prompt: string; origin: string } | undefined {
  const texts = typeof content === 'string' ? [content] : textsOf(parts);
  const origin = isObject(line.origin) ? str(line.origin.kind) : undefined;
  const injected = line.isMeta === true || line.isCompactSummary === true;
  if (texts.length === 0 || parts.some((p) => p.type === 'tool_result')) return undefined;
  if (origin === undefined && injected) return undefined;
  return { prompt: texts.join('\n'), origin: origin ?? 'human' };
}

function recordResults(results: Map<string, Result>, line: Raw, parts: Raw[], at: number) {
  const agentId = isObject(line.toolUseResult) ? str(line.toolUseResult.agentId) : undefined;
  for (const p of parts) {
    const id = str(p.tool_use_id);
    if (p.type === 'tool_result' && id !== undefined) {
      results.set(id, { ended: at, failed: p.is_error === true, output: outputOf(p.content), agentId });
    }
  }
}

/** Each assistant line of a request repeats its id; the last line gives the end and the tokens. */
function addRequest(turn: OpenTurn, message: Raw, parts: Raw[], at: number) {
  const id = str(message.id) ?? '';
  const usage: Raw = isObject(message.usage) ? message.usage : {};
  const cached = count(usage.cache_read_input_tokens);
  const before = turn.requests.get(id);
  for (const p of parts) {
    const callId = str(p.id);
    const name = str(p.name);
    if (p.type === 'tool_use' && callId !== undefined && name !== undefined) {
      turn.calls.push({ id: callId, name, input: p.input, started: at });
    }
  }
  turn.requests.set(id, {
    request: {
      id,
      model: str(message.model),
      started: before?.request.started ?? turn.lastUser,
      ended: at,
      stopReason: str(message.stop_reason),
      promptTokens: count(usage.input_tokens) + count(usage.cache_creation_input_tokens) + cached,
      cachedTokens: cached,
      outputTokens: count(usage.output_tokens),
    },
    texts: [...(before?.texts ?? []), ...textsOf(parts)],
  });
}

function toTurn(turn: OpenTurn, results: Map<string, Result>): ClaudeTurn {
  const requests = [...turn.requests.values()].map(({ request, texts }) => ({
    ...request,
    text: texts.length > 0 ? texts.join('\n') : undefined,
  }));
  const tools = turn.calls.map((call): ClaudeTool => {
    const result = results.get(call.id);
    return result
      ? { ...call, done: true, ended: result.ended, failed: result.failed, output: result.output, agentId: result.agentId }
      : { ...call, done: false, ended: call.started, failed: false };
  });
  const last = requests.at(-1);
  const lastTool = tools.at(-1);
  const handback = lastTool?.name === 'SubagentHandback' && lastTool.done && !lastTool.failed ? lastTool : undefined;
  const stopped = last?.stopReason !== undefined && last.stopReason !== 'tool_use';
  return {
    started: turn.started,
    ended: Math.max(turn.lineEnd, ...requests.map((r) => r.ended), ...tools.map((t) => t.ended)),
    finished: handback !== undefined || stopped,
    prompt: turn.prompt,
    origin: turn.origin,
    requests,
    tools,
    report: handback ? handbackMessage(handback) : stopped ? last?.text : undefined,
  };
}

function handbackMessage(tool: ClaudeTool): string | undefined {
  return isObject(tool.input) ? str(tool.input.message) : undefined;
}
