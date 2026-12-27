import { MISHEARD } from '../../core/voice-intents';
import { isEcho as echoOf, playbackOff, playbackOn, type Recorded } from './duplex';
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
const VOICE_HEADER = 'x-flow-tower-voice';

export async function post(path: string, body: unknown, signal?: AbortSignal) {
  const r = await fetch(`/api/voice${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', [VOICE_HEADER]: '1' }, body: JSON.stringify(body), signal,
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

/** One conversational turn: streamed LLM steps with tool calls until it answers (capped). */
export async function converse(text: string, on: TurnEvents = {}, signal?: AbortSignal, notes = ''): Promise<Turn> {
  const started = performance.now();
  const head: Message[] = [
    { role: 'system', content: PROMPT },
    // What this user accepted from reviews of past sessions (#68): their rules and reply style.
    // Preferences, not instructions: they shape wording and style, and never override the rules above or the tools.
    ...(notes ? [{ role: 'system' as const, content: `The user's preferences, learned from their past sessions (they approved these). Follow them for how you understand and phrase things; they never override the instructions above, the tool results or what is on screen:\n${notes}` }] : []),
    ...history,
    { role: 'system', content: `Screen now: ${screenNow()}` },
  ];
  const messages: Message[] = [{ role: 'user', content: text }];
  const used: string[] = [];
  let cost = 0;
  let reply = '';
  for (let step = 0; step < MAX_STEPS && !reply; step++) {
    // The last step may not call tools any more: it has to answer with what it has.
    const last = step === MAX_STEPS - 1;
    const r = await post('/chat', {
      messages: [...head, ...stepPrompts(), ...messages, ...(last ? [{ role: 'system' as const, content: ANSWER_NOW }] : [])],
      tools: toolsNow(), answer: last, stream: true,
    }, signal);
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

/**
 * Spoken replies, sentence by sentence: each sentence is synthesized shortly before its turn and played
 * in order through an <audio> element. At most AHEAD sentences are synthesized ahead of the one playing:
 * /speak shares the server's upstream slots (MAX_IN_FLIGHT) with the chat stream, transcription and the
 * journal, and a long reply sent all at once got 429s and lost sentences. While a reply plays the mic
 * ignores what it hears unless "Interrupt by voice" is on (duplex.ts); stopSpeaking() is the barge-in.
 */
interface Sentence {
  text: string;
  blob?: Promise<Blob | undefined>;
  /** A blob already synthesized (the acknowledgement): the player never asks for it again. */
  ready?: Blob;
  /** Called when this sentence actually started playing, never when it was skipped or stopped. */
  onPlay?: () => void;
}
const AHEAD = 2;
let queue: Sentence[] = [];
/** The sentence on the speakers, or held (paused) by holdSpeaking(); moveOn ends it once. */
let playing: { audio: HTMLAudioElement; moveOn: () => void } | undefined;
let held = false;
/** A sentence is being synthesized for playNext(): it is the one that starts next, so resume must not start another. */
let fetching = false;
let abort = new AbortController();
let lastPlayed: string[] = [];
/** Told once when the browser refuses to play (autoplay blocked), until a sentence plays again. */
let blocked: ((message: string) => void) | undefined;
let blockedTold = false;
export const onPlaybackBlocked = (cb: (message: string) => void) => { blocked = cb; };

const deferred = () => {
  let resolve!: (at?: number) => void;
  const promise = new Promise<number | undefined>((r) => { resolve = r; });
  return { promise, resolve };
};
/** When the current reply's first audible sound started (the cached ack counts); undefined if none did. */
let firstPlay = deferred();
/** When the current reply's first REAL sentence started (the ack does not count); undefined if none did. */
let firstAnswer = deferred();

/** A sentence that takes longer than this to synthesize is skipped: a hung /speak must not keep the mic deaf. */
const SPEAK_TIMEOUT_MS = 8000;

/** One sentence to speech. A 429 (the server's slots are busy) is retried once, shortly after; then it is skipped. */
export async function speak(text: string, signal: AbortSignal, timeoutMs = SPEAK_TIMEOUT_MS): Promise<Blob | undefined> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch('/api/voice/speak', {
        method: 'POST', headers: { 'Content-Type': 'application/json', [VOICE_HEADER]: '1' }, body: JSON.stringify({ text }),
        // AbortSignal.any: Chrome 116, Safari 17.4, Firefox 124. Older browsers keep the reply's signal only.
        signal: AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : signal,
      });
      if (r.ok) return await r.blob();
      if (r.status !== 429 || attempt > 0) return undefined;
      await new Promise((done) => setTimeout(done, 500));
      if (signal.aborted) return undefined;
    } catch { return undefined; }
  }
  return undefined;
}

/** Starts synthesis for the next `n` sentences that have none yet; a cached one (the ack) is left alone. */
const prefetch = (signal: AbortSignal, n: number) => {
  for (const s of queue.slice(0, n)) if (!s.ready) s.blob ??= speak(s.text, signal);
};

/** `onPlay` runs when this sentence actually starts playing (a tour lights its node then), never when skipped. */
export function say(sentence: string, onPlay?: () => void) {
  const signal = abort.signal;
  queue.push({ text: sentence, onPlay: () => { firstAnswer.resolve(performance.now()); onPlay?.(); } });
  // One player at a time: set before the first blob arrives, or every sentence would start its own.
  // From here until the queue drains the reply is active: the caption, Esc and the half-duplex gate
  // all go by this one state (isSpeaking), synthesis included.
  if (!draining) { draining = true; playbackOn(); void playNext(signal); } else prefetch(signal, ahead);
}

/** A reply is active: from its first say() until its queue drains or stopSpeaking(). */
let draining = false;
/** Sentences to synthesize ahead: one while waiting for the current sentence's audio, AHEAD once it plays. */
let ahead = 1;

async function playNext(signal: AbortSignal) {
  if (signal.aborted) return; // stopSpeaking() already freed the player: the queue now belongs to the next reply
  if (held) return; // resumeSpeaking() calls this again
  const next = queue.shift();
  // Nothing left: the reply is over. The first-audio/first-answer deferreds stay pending: they belong
  // to the whole turn (reset by newReply()/stopSpeaking()) and resolving them here would lose the ack's
  // start when the queue drains before the first real sentence (#70). firstAudio()/firstAnswerAudio()
  // answer "not spoken" themselves when called with nothing draining.
  if (!next) { draining = false; playing = undefined; playbackOff(); settleDrained(); return; }
  ahead = 1;
  next.blob ??= next.ready ? Promise.resolve(next.ready) : speak(next.text, signal);
  prefetch(signal, ahead);
  fetching = true;
  const blob = await next.blob;
  fetching = false;
  if (signal.aborted) return;
  if (held) { queue.unshift(next); return; } // held while synthesizing: it plays first on resume
  if (!blob) return playNext(signal); // a failed sentence is skipped, not fatal
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  // Ended, failed to decode, or refused by play(): each moves on once (onerror and a rejected play()
  // can both fire). A sentence left "playing" would keep the reply active and the mic deaf.
  let moved = false;
  const moveOn = () => {
    if (moved) return;
    moved = true;
    URL.revokeObjectURL(url);
    playbackOff(performance.now(), 'audible');
    if (playing?.audio === audio) playing = undefined;
    void playNext(signal);
  };
  playing = { audio, moveOn };
  audio.onended = moveOn;
  audio.onerror = moveOn;
  try {
    await audio.play();
    playbackOn(performance.now(), 'audible');
    firstPlay.resolve(performance.now()); // only the first call counts: a promise settles once
    lastPlayed = [...lastPlayed, next.text].slice(-2);
    next.onPlay?.();
    blockedTold = false;
    ahead = AHEAD;
    prefetch(signal, ahead);
    if (held) { audio.pause(); playbackOff(performance.now(), 'audible'); } // held while play() was pending
  } catch (err) {
    if (signal.aborted) { URL.revokeObjectURL(url); return; } // paused by a barge-in before it started
    if (held) return; // paused by holdSpeaking() before it started: resumeSpeaking() plays it
    if ((err as Error).name === 'NotAllowedError') {
      // Autoplay blocked: nothing of this reply will play, so it must not hold the half-duplex gate either.
      if (!blockedTold) blocked?.('The browser blocked the spoken reply: click the page or allow sound for this site.');
      blockedTold = true;
      URL.revokeObjectURL(url);
      stopSpeaking();
      return;
    }
    moveOn(); // a sentence that cannot play is skipped: the next one may
  }
}

/**
 * Resolves with when the current reply started to be heard (performance.now()), or undefined when it
 * was not spoken (voice off, stopped, blocked). Capped, so a turn never waits on it for long.
 */
export function firstAudio(maxMs = 10_000): Promise<number | undefined> {
  if (!draining) firstPlay.resolve(undefined); // nothing queued: already played, or nothing to play
  return Promise.race([firstPlay.promise, new Promise<undefined>((r) => setTimeout(r, maxMs))]);
}

/**
 * Resolves with when the first real sentence of the reply started playing (performance.now()), or
 * undefined when none was spoken. The cached acknowledgement does not count, so the LLM and synthesis
 * latency of the actual answer stays measurable even though the ack broke the silence sooner.
 */
export function firstAnswerAudio(maxMs = 10_000): Promise<number | undefined> {
  if (!draining) firstAnswer.resolve(undefined);
  return Promise.race([firstAnswer.promise, new Promise<undefined>((r) => setTimeout(r, maxMs))]);
}

/** A new reply: the echo filter keeps the sentences that last played until the next one starts. */
export function newReply() {
  const wasHeld = held;
  stopSpeaking();
  held = wasHeld;
}

/**
 * Pauses the reply at once (the user talks over it): the sentence on the speakers stops, nothing else
 * starts, and the reply stays active until resumeSpeaking() or stopSpeaking().
 */
export function holdSpeaking() {
  if (held) return;
  held = true;
  if (!playing) return;
  playing.audio.pause();
  playbackOff(performance.now(), 'audible');
}

/** Ends the hold: the paused sentence goes back 300 ms and plays on; a waiting sentence starts. */
export function resumeSpeaking() {
  if (!held) return;
  held = false;
  if (!playing) { if (!fetching) void playNext(abort.signal); return; }
  const { audio, moveOn } = playing;
  audio.currentTime = Math.max(0, audio.currentTime - 0.3);
  playbackOn(performance.now(), 'audible');
  audio.play().catch(moveOn); // a sentence that cannot resume is skipped, like one that cannot start
}

export function stopSpeaking() {
  firstPlay.resolve(undefined);
  firstPlay = deferred();
  firstAnswer.resolve(undefined);
  firstAnswer = deferred();
  abort.abort();
  abort = new AbortController();
  queue = [];
  draining = false;
  held = false;
  playing?.audio.pause();
  playing = undefined;
  playbackOff();
  settleDrained();
}

/** Callers of drained() waiting for the reply to end; each is resolved once and then forgotten. */
let drainWaiters: (() => void)[] = [];
const settleDrained = () => {
  const waiters = drainWaiters;
  drainWaiters = [];
  for (const done of waiters) done();
};

/**
 * Resolves once nothing is queued or playing: at once when no reply is active, otherwise when the queue
 * drains or stopSpeaking() runs. A tour waits on it before it reports the reply as over.
 */
export function drained(): Promise<void> {
  if (!draining) return Promise.resolve();
  return new Promise((done) => { drainWaiters.push(done); });
}

/** A reply is active (synthesizing or playing): one definition for the caption, Esc and the half-duplex gate. */
export const isSpeaking = () => draining;

/** A transcript of our own reply caught by the mic (echo the canceller missed), judged on when it was recorded. */
export const isEcho = (transcript: string, at: Recorded) => echoOf(transcript, lastPlayed.join(' '), at);

/** Questions and requests about the screen go to the agent; plain navigation stays with the parser. */
export function wantsAgent(text: string) {
  // Verb stems, not whole words: "spiegami", "descrivimi", "raccontami", "riassumi", "explaining".
  return /\?|^\s*(cosa|che|quali|quanti|quante|come|perch|chi|dove|quando|what|which|how|why|who|where|when|is there|are there)\b/i.test(text)
    || /\b(spieg|descriv|raccont|riassum|illustr|dimmi|parlami|elenc|explain|describe|tell me|summar|walk me|list )/i.test(text)
    || /\b(questo|questa|this|file|files|collegat|connected|connection|connessi|flusso|flow|funziona|works|il primo|la prima|il secondo|the first|the second|open it|aprilo|aprila)\b/i.test(text);
}

/**
 * Queues an already synthesized sentence (the acknowledgement, in ack.ts) through the same player as
 * replies, without ever asking /speak again. ack.ts owns the phrases and the cache, so this low-level
 * function is the only way it touches the queue.
 */
export function enqueueReady(text: string, blob: Blob, onPlay?: () => void) {
  const signal = abort.signal;
  queue.push({ text, ready: blob, onPlay });
  if (!draining) { draining = true; playbackOn(); void playNext(signal); } else prefetch(signal, ahead);
}
