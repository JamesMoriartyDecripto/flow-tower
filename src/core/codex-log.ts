import { isObject, str } from './trace-run.ts';
import { parseLines, partsOf, textsOf, timeOf, type Raw, type SessionLog, type SessionRequest, type SessionTool, type SessionTurn } from './session-log.ts';

const KINDS = new Set(['task_started', 'turn_context', 'token_usage_record', 'item_completed', 'task_complete', 'turn_aborted']);

interface OpenTurn {
  turn: SessionTurn;
  prompts: string[];
  texts: string[];
  model?: string;
  boundary: number;
}

/** Reads the JSON lines of a Codex session log into turns. Lines it does not understand are skipped. */
export function readCodexLog(text: string): SessionLog {
  const log: SessionLog = { turns: [] };
  const open = new Map<string, OpenTurn>();
  let metaSeen = false;
  let copiesBelow: number | undefined;
  for (const line of parseLines(text)) {
    const payload = isObject(line.payload) ? line.payload : undefined;
    if (!payload) continue;
    const ordinal = figure(line.ordinal);
    if (copiesBelow !== undefined && ordinal !== undefined && ordinal < copiesBelow) continue;
    if (line.type === 'session_meta') {
      if (!metaSeen) copiesBelow = figure(payload.subagent_history_start_ordinal);
      metaSeen = true;
      log.id ??= str(payload.id);
      log.cwd ??= str(payload.cwd);
      continue;
    }
    const turnId = str(payload.turn_id);
    const at = timeOf(line);
    if (turnId === undefined || at === undefined) continue;
    const kind = line.type === 'event_msg' ? str(payload.type) : str(line.type);
    if (!open.has(turnId) && kind === 'task_started') open.set(turnId, newTurn(at));
    const current = open.get(turnId);
    if (!current || !KINDS.has(kind ?? '')) continue;
    current.turn.ended = Math.max(current.turn.ended, at);
    applyLine(current, kind, payload, at);
  }
  log.turns = [...open.values()].map(finish);
  return log;
}

function newTurn(at: number): OpenTurn {
  return {
    turn: { started: at, ended: at, finished: false, prompt: '', origin: 'codex', requests: [], tools: [] },
    prompts: [],
    texts: [],
    boundary: at,
  };
}

function applyLine(current: OpenTurn, kind: string | undefined, payload: Raw, at: number) {
  switch (kind) {
    case 'turn_context':
      current.model = str(payload.model);
      break;
    case 'token_usage_record':
      addRequest(current, payload, at);
      break;
    case 'item_completed':
      addItem(current, payload, at);
      break;
    case 'task_complete':
      current.turn.finished = true;
      current.turn.report = str(payload.last_agent_message);
      break;
    case 'turn_aborted':
      current.turn.finished = false;
      current.turn.stopped = true;
      break;
  }
}

function finish({ turn, prompts }: OpenTurn): SessionTurn {
  return { ...turn, prompt: prompts.join('\n\n'), origin: prompts.length > 0 ? 'human' : 'codex' };
}

const figure = (v: unknown) => (typeof v === 'number' ? v : undefined);
const millis = (v: unknown, fallback: number) => (typeof v === 'number' ? v : fallback);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);

function addRequest(current: OpenTurn, payload: Raw, at: number) {
  const usage: Raw = isObject(payload.usage) ? payload.usage : {};
  const request: SessionRequest = {
    id: str(payload.response_id) ?? '',
    model: str(payload.model) ?? current.model,
    started: current.boundary,
    ended: at,
    promptTokens: figure(usage.input_tokens),
    cachedTokens: figure(usage.cached_input_tokens),
    outputTokens: figure(usage.output_tokens),
    text: current.texts.length > 0 ? current.texts.join('\n') : undefined,
  };
  current.turn.requests.push(request);
  current.texts = [];
  current.boundary = at;
}

function addItem(current: OpenTurn, payload: Raw, at: number) {
  const item = isObject(payload.item) ? payload.item : undefined;
  if (!item) return;
  const started = millis(payload.started_at_ms, at);
  const ended = millis(payload.completed_at_ms, at);
  switch (str(item.type)) {
    case 'UserMessage':
      current.prompts.push(...textsOf(partsOf(item.content), 'text'));
      return;
    case 'AgentMessage':
      current.texts.push(...textsOf(partsOf(item.content), 'Text'));
      return;
  }
  const tool = toolOf(item, started, ended);
  if (!tool) return;
  current.turn.tools.push(tool);
  current.boundary = ended;
}

function toolOf(item: Raw, started: number, ended: number): SessionTool | undefined {
  const id = str(item.id) ?? '';
  const failed = item.status === 'failed' || (typeof item.exit_code === 'number' && item.exit_code !== 0);
  const base = { id, started, ended, done: true, failed };
  switch (str(item.type)) {
    case 'CommandExecution':
      return { ...base, name: 'shell', input: { command: strings(item.command).join(' ') }, output: str(item.aggregated_output) };
    case 'FileChange': {
      const paths = Object.keys(isObject(item.changes) ? item.changes : {});
      const output = [str(item.stdout), str(item.stderr)].filter((s) => s !== undefined && s !== '').join('\n');
      return { ...base, name: 'apply_patch', input: { path: paths[0], files: paths }, output: output || undefined };
    }
    case 'Extension':
      return { ...base, name: str(item.kind) ?? '', input: { query: item.query } };
    case 'ImageView':
      return { ...base, name: 'view_image', input: { path: item.path } };
    case 'SubAgentActivity':
      return str(item.kind) === 'started'
        ? { ...base, name: 'subagent', input: { agent: str(item.agent_path) }, agentId: str(item.agent_thread_id) }
        : undefined;
    default:
      return undefined;
  }
}
