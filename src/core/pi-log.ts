import { isObject, str } from './trace-run.ts';
import { count, outputOf, parseLines, partsOf, textsOf, timeOf, type Raw, type SessionLog, type SessionRequest, type SessionTool, type SessionTurn } from './session-log.ts';

interface Call {
  id: string;
  name: string;
  input: unknown;
  started: number;
  result?: Result;
}

interface Result {
  ended: number;
  started?: number;
  failed: boolean;
  output?: string;
}

interface OpenTurn {
  started: number;
  lineEnd: number;
  prompt: string;
  requests: SessionRequest[];
  calls: Call[];
}

/**
 * Reads the JSON lines of a Pi session log into turns. Lines it does not understand are skipped, and so are the
 * messages whose `id` is in `known`, the lines a fork copies from its parent.
 */
export function readPiLog(text: string, known: ReadonlySet<string> = new Set()): SessionLog {
  const log: SessionLog = { turns: [] };
  const open: OpenTurn[] = [];
  let current: OpenTurn | undefined;
  for (const line of parseLines(text)) {
    if (line.type === 'session') {
      log.id ??= str(line.id);
      log.cwd ??= str(line.cwd);
      continue;
    }
    if (line.type === 'session_info') {
      const name = str(line.name);
      if (name) log.title = name;
      continue;
    }
    const at = timeOf(line);
    const message = isObject(line.message) ? line.message : undefined;
    if (line.type !== 'message' || at === undefined || !message || known.has(str(line.id) ?? '')) continue;
    if (message.role === 'user') {
      const prompt = promptOf(message.content);
      if (prompt === undefined) continue;
      if (current && current.requests.length === 0) {
        current.prompt = `${current.prompt}\n\n${prompt}`;
      } else {
        current = { started: at, lineEnd: at, prompt, requests: [], calls: [] };
        open.push(current);
      }
    }
    if (!current) continue;
    current.lineEnd = Math.max(current.lineEnd, at);
    if (message.role === 'assistant') addRequest(current, line, message, at);
    else if (message.role === 'toolResult') recordResult(open, message, at);
  }
  log.turns = open.map(toTurn);
  return log;
}

function promptOf(content: unknown): string | undefined {
  const texts = (typeof content === 'string' ? [content] : textsOf(partsOf(content))).filter((t) => t.trim() !== '');
  return texts.length > 0 ? texts.join('\n') : undefined;
}

const FAILED_REASONS = new Set(['error', 'aborted']);

function stopOf(reason: string | undefined): string | undefined {
  if (reason === 'toolUse') return 'tool_use';
  if (reason === 'length') return 'max_tokens';
  return reason;
}

function addRequest(turn: OpenTurn, line: Raw, message: Raw, at: number) {
  const usage: Raw = isObject(message.usage) ? message.usage : {};
  const cost: Raw = isObject(usage.cost) ? usage.cost : {};
  const counted = count(usage.totalTokens) > 0;
  const parts = partsOf(message.content);
  for (const p of parts) {
    const id = str(p.id);
    const name = str(p.name);
    if (p.type === 'toolCall' && id !== undefined && name !== undefined) {
      turn.calls.push({ id, name, input: p.arguments, started: at });
    }
  }
  const texts = textsOf(parts);
  turn.requests.push({
    id: str(message.responseId) ?? str(line.id) ?? '',
    model: str(message.model),
    started: typeof message.timestamp === 'number' ? message.timestamp : at,
    ended: at,
    stopReason: stopOf(str(message.stopReason)),
    failed: FAILED_REASONS.has(str(message.stopReason) ?? '') || undefined,
    promptTokens: counted ? count(usage.input) + count(usage.cacheRead) + count(usage.cacheWrite) : undefined,
    cachedTokens: counted ? count(usage.cacheRead) : undefined,
    outputTokens: counted ? count(usage.output) : undefined,
    cost: cost.totalFromProvider === true && typeof cost.total === 'number' ? cost.total : undefined,
    text: texts.length > 0 ? texts.join('\n') : undefined,
  });
}

function recordResult(open: OpenTurn[], message: Raw, at: number) {
  const id = str(message.toolCallId);
  const call = open
    .flatMap((turn) => turn.calls)
    .findLast((c) => c.id === id && c.result === undefined);
  if (!call) return;
  const durationMs = message.durationMs;
  call.result = {
    ended: at,
    started: typeof durationMs === 'number' ? at - durationMs : undefined,
    failed: message.isError === true,
    output: outputOf(message.content),
  };
}

function toTurn(turn: OpenTurn): SessionTurn {
  const tools = turn.calls.map((call): SessionTool => {
    const { id, name, input, started, result } = call;
    return {
      id,
      name,
      input,
      started: result?.started ?? started,
      ended: result?.ended ?? started,
      done: result !== undefined,
      failed: result?.failed ?? false,
      output: result?.output,
    };
  });
  const last = turn.requests.at(-1);
  const stopped = last?.failed === true;
  const finished = last?.stopReason !== undefined && !stopped && last.stopReason !== 'tool_use';
  return {
    started: turn.started,
    ended: Math.max(turn.lineEnd, ...turn.requests.map((r) => r.ended), ...tools.map((t) => t.ended)),
    finished,
    stopped: stopped || undefined,
    prompt: turn.prompt,
    origin: 'human',
    requests: turn.requests,
    tools,
    report: finished ? last?.text : undefined,
  };
}
