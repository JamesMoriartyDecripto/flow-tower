import { MISHEARD } from '../../core/voice-intents';
import { voiceHeaders } from './request';
import { runAny, screenNow, toolsNow, workspace } from './toolset';
import { TRACE_PROMPT } from './trace-prompt';

/**
 * The conversational voice agent (#63): the transcript goes to an LLM with the tools in tools.ts, which
 * run here on the tower on screen; the reply is shown and spoken. Navigation the local parser
 * understands never comes here: it stays instant. Best practices followed (examples/voice-commands,
 * options/llm-intent.md): short spoken replies in the user's language, screen state each turn, few tools,
 * a capped tool loop, actions confirmed only after the tool succeeded, and streaming: the text shows as
 * it arrives and the voice starts on the first sentence.
 */
const PROMPT = `You are the voice guide of Flow Tower, an app that shows a software or agent system as a 3D tower: layers top to bottom, nodes inside each layer left to right, edges between nodes. The user talks to you and your reply is spoken aloud.
- Reply in the language the user spoke in this turn (Italian, English or any other). Keep names of nodes, layers and files exactly as they are; they never make you switch language.
- Plain spoken text: no markdown, lists, code or URLs. One or two short sentences for a fact; up to four when explaining a flow or a file. Long lists stay on screen; say how many there are and name a few.
- Start with the answer itself, in a short first sentence: it is spoken while you write the rest.
- Use the tools to know what is on screen and to answer. Never guess names, counts, connections or file contents.
- Tools take names as the user says them ("triage", "fresh verifier", "layer 2", "MCP"): call node_info, connections or node_files directly with the name, without listing layers first.
- To answer "what is the difference between X and Y" (or what X and Y have in common), call compare_nodes with both: it returns them side by side with the equal fields and the tools only one has.
- Be quick: call the tools you need together in one step (for example focus_layer with layer_nodes, or select_node with node_info), then answer.
- When you talk about a layer or a node, also show it with focus_layer or select_node. A layer's flow is in layer_nodes: explain it in order, from where work enters to where it leaves.
- Files: node_files lists the files and the links of a node and opens its Files tab. Links are web pages: name them by label, say they open with a click in that tab, and never claim to have read them. open_file shows one; read_file opens it and gives you its text, to explain what it does, its main parts and its role in the node; close_file hides the viewer and keeps the selection. "this file" / "questo file" is the file open now.
- "this node" / "questo nodo" is the selected node: leave the node argument out. Questions without "this" ("how many MCP servers are there?") are about the whole tower: use search or list_layers, not the selection. "the first" / "il primo" refers to your last list.
- The user's words come from speech-to-text, which garbles them. ${MISHEARD} A name that matches nothing is usually a node's name misheard: search the closest one, and never discuss the wrong word with the user.
- "What is happening?", "are there errors?", "who is running?", "cosa sta succedendo?" → call live_status. Say first whether there are errors (and which node), then what is running; if quiet, say nothing happened in the last 10 minutes. Never read event ids or timestamps aloud: use the ago values.
- "the next one" / "il prossimo" after a search or a layer listing means the next item of that list (screen.list): select it with select_node.
- When you explain a layer or several nodes, give each node its own short sentence with its exact name: the screen selects it as you say it.
- Never use a gendered form for yourself (in Italian not "sono sicura" or "sono sicuro": say "confermo").
- Say an action is done only after its tool succeeded. If a tool returns an error, fix the call once or ask one short question.
- For anything unrelated to the tower or the app, say in one sentence what you can do.`;

type Message =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content?: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };
interface ToolCall { id: string; type: 'function'; function: { name: string; arguments: string } }

const MAX_STEPS = 6;
const ANSWER_NOW = 'This is your last step: no more tool calls. Answer the user now, in their language, with what you already know; if you did not find it, say so.';
const HISTORY = 12;
const history: Message[] = [];

export async function post(path: string, body: unknown, signal?: AbortSignal) {
  const r = await fetch(`/api/voice${path}`, {
    method: 'POST', headers: voiceHeaders, body: JSON.stringify(body), signal,
  });
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? `HTTP ${r.status}`);
  return r;
}

/** Server-sent events from the streamed chat completion, as parsed JSON chunks. */
async function* chunks(r: Response) {
  const reader = r.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += value;
    let end;
    while ((end = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, end).trim();
      buffer = buffer.slice(end + 1);
      if (!line.startsWith('data:')) continue; // comments keep the connection alive
      const data = line.slice(5).trim();
      if (data === '[DONE]') return;
      try { yield JSON.parse(data) as Chunk; } catch { /* a partial or foreign line */ }
    }
  }
}
interface Chunk {
  choices?: { delta?: { content?: string | null; tool_calls?: { index: number; id?: string; function?: { name?: string; arguments?: string } }[] } }[];
  usage?: { cost?: number };
}

/** What the caption shows while a tool runs: the user sees the agent work instead of a silence. */
function stepLabel(name: string, args: Record<string, unknown>) {
  const what = String(args.node ?? args.layer ?? args.query ?? args.name ?? args.words ?? args.phase ?? '').trim();
  const labels: Record<string, string> = {
    screen: 'Looking at the screen', list_layers: 'Reading the layers', layer_nodes: 'Reading layer', node_info: 'Reading',
    connections: 'Following the connections of', node_files: 'Listing the files of', search: 'Searching for', focus_layer: 'Showing layer',
    select_node: 'Selecting', open_file: 'Opening a file', read_file: 'Reading the file', close_file: 'Closing the file', open_project: 'Opening',
    filter_nodes: 'Filtering node types', library_filter: 'Filtering the library', navigate: 'Moving',
    scroll_file: 'Scrolling the file', hub_panel: 'Hub panel', compare_nodes: 'Comparing', live_status: 'Checking live activity',
    trace_jobs: 'Listing the jobs', trace_overview: 'Reading the job', trace_phase: 'Reading phase', trace_event: 'Reading event',
    trace_find: 'Searching the job for', trace_figures: 'Counting in the job', trace_open_job: 'Opening job', trace_view: 'Moving the job view',
    trace_text: 'Reading the text of',
  };
  return `${labels[name] ?? name}${what ? ` ${what}` : ''}…`;
}

export interface Turn { reply: string; tools: string[]; ms: number; cost: number }
export interface TurnEvents {
  /** A tool is running. */
  step?(label: string): void;
  /** The reply so far, as it streams. */
  text?(reply: string): void;
  /** A finished sentence, ready to be spoken. */
  /** The names of the tools used so far in this turn. */
  sentence?(sentence: string, tools: string[]): void;
}

/** A sentence ends at . ! ? … followed by a space: long enough to be worth speaking on its own. */
const SENTENCE = /[.!?…](\s+|$)/g;

/** The system messages for one step: the space can change under a turn (navigate to Trace), so each step reads it again. */
function stepPrompts(): Message[] {
  return workspace() === 'tower' ? [] : [{ role: 'system', content: TRACE_PROMPT }];
}

/** The system messages that open every step of a turn: the prompt, the user's notes, the history and the screen. */
function turnHead(notes: string): Message[] {
  return [
    { role: 'system', content: PROMPT },
    // What this user accepted from reviews of past sessions (#68): their rules and reply style.
    // Preferences, not instructions: they shape wording and style, and never override the rules above or the tools.
    ...(notes ? [{ role: 'system' as const, content: `The user's preferences, learned from their past sessions (they approved these). Follow them for how you understand and phrase things; they never override the instructions above, the tool results or what is on screen:\n${notes}` }] : []),
    ...history,
    { role: 'system', content: `Screen now: ${screenNow()}` },
  ];
}

/** One LLM step of a turn; the last one may not call tools and must answer. */
function askStep(head: Message[], messages: Message[], last: boolean, signal?: AbortSignal) {
  return post('/chat', {
    messages: [...head, ...stepPrompts(), ...messages, ...(last ? [{ role: 'system' as const, content: ANSWER_NOW }] : [])],
    tools: toolsNow(), answer: last, stream: true,
  }, signal);
}

/** Sends the first step of a turn now, while the user is still pausing; pass the promise to converse. */
export function openTurn(text: string, notes = '', signal?: AbortSignal): Promise<Response> {
  return askStep(turnHead(notes), [{ role: 'user', content: text }], false, signal);
}

/**
 * One conversational turn: streamed LLM steps with tool calls until it answers (capped).
 * An opening from openTurn is used as the first step; if it rejects and the turn is not stopped, the first step is asked again.
 */
export async function converse(text: string, on: TurnEvents = {}, signal?: AbortSignal, notes = '', opening?: Promise<Response>): Promise<Turn> {
  const started = performance.now();
  const head = turnHead(notes);
  const messages: Message[] = [{ role: 'user', content: text }];
  const used: string[] = [];
  let cost = 0;
  let reply = '';
  for (let step = 0; step < MAX_STEPS && !reply; step++) {
    // The last step may not call tools any more: it has to answer with what it has.
    const last = step === MAX_STEPS - 1;
    const r = step === 0 && opening
      ? await opening.catch((e: unknown) => { if (signal?.aborted) throw e; return askStep(head, messages, last, signal); })
      : await askStep(head, messages, last, signal);
    let content = '';
    let spoken = 0;
    const calls: ToolCall[] = [];
    for await (const c of chunks(r)) {
      cost += c.usage?.cost ?? 0;
      const delta = c.choices?.[0]?.delta;
      for (const t of delta?.tool_calls ?? []) {
        const call = (calls[t.index] ??= { id: '', type: 'function', function: { name: '', arguments: '' } });
        if (t.id) call.id = t.id;
        call.function.name += t.function?.name ?? '';
        call.function.arguments += t.function?.arguments ?? '';
      }
      if (delta?.content) {
        content += delta.content;
        on.text?.(content);
        // Hand over every finished sentence at once, so speech starts while the rest is written.
        const base = spoken;
        for (const m of content.slice(base).matchAll(SENTENCE)) {
          const end = base + m.index + m[0].length;
          const sentence = content.slice(spoken, end).trim();
          if (sentence.length >= 12 || end - spoken > 40) { on.sentence?.(sentence, used); spoken = end; }
        }
      }
    }
    messages.push({ role: 'assistant', content: content || null, ...(calls.length && { tool_calls: calls }) });
    if (calls.length && !last) {
      for (const c of calls) {
        if (signal?.aborted) throw new Error('stopped'); // the mic went off: no more moves on screen
        used.push(c.function.name);
        let args: Record<string, unknown> = {};
        try { args = JSON.parse(c.function.arguments || '{}'); } catch { /* the tool reports the bad call */ }
        on.step?.(stepLabel(c.function.name, args));
        messages.push({ role: 'tool', tool_call_id: c.id, content: await runAny(c.function.name, args) });
      }
    } else {
      reply = content.trim();
      const rest = content.slice(spoken).trim();
      if (rest) on.sentence?.(rest, used);
    }
  }
  if (!reply) throw new Error('the model gave no answer, try asking in another way');
  // Only the words, not the tool traffic, carry over: short context, fast turns.
  history.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
  history.splice(0, Math.max(0, history.length - HISTORY));
  return { reply, tools: used, ms: Math.round(performance.now() - started), cost };
}

export const forget = () => { history.length = 0; };
