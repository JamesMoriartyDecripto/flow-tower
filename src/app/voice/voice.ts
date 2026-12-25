import { create } from 'zustand';
import { usePrefs } from '../settings';
import { useStore } from '../store';
import { isFixed, parseCommand, type VoiceAction } from './commands';
import { decide, rememberReply, type Verdict } from './decide';
import { pickOf } from './pick';
import { followSentence } from './follow';
import { execute, NOT_UNDERSTOOD } from './actions';
import { openMic, type Mic } from './mic';
import { ackLanguage, armAck, warmAck } from './ack';
import { drained, firstAnswerAudio, firstAudio, converse, forget, holdSpeaking, isEcho, isSpeaking, newReply, onPlaybackBlocked, resumeSpeaking, say, stopSpeaking, wantsAgent } from './agent';
import { narrateLayer } from './narrate';
import { narrateTower } from './narrate-tower';
import { isTourCommand, isTouring, stopTour, tourControl, type TourDeps } from './tour';
import { clearAgentSearch } from './tools';
import { voiceUnavailable } from './unavailable';
import { bargeIn, keepClip, playedDuring, type Recorded } from './duplex';
import { createInterrupter } from './interrupt';
import { isHallucination, otherScript, stripNoise } from './noise';
import { transcribe as upload, type Transcript } from './transcribe';
import { applyAliases, interrupted, judgeLast, loadMemory, notesForAgent, record, reviewIfDue } from './journal';

export type VoiceStatus = 'off' | 'starting' | 'listening' | 'hearing' | 'thinking';

interface VoiceState {
  status: VoiceStatus;
  /** The server has OPENROUTER_API_KEY (GET /api/voice). */
  cloud?: boolean;
  /** The server has an agent model: questions and unknown commands get a spoken answer (#63). */
  agent?: boolean;
  /** The threshold a decision needs to act (#518); undefined when the server has no decision model. */
  decideAt?: number;
  heard?: string;
  did?: string;
  error?: string;
  /** Suggestions from the journal review waiting in Settings > Voice (#68). */
  suggestions?: number;
  /** A command that named several things: the next "one" / "two" / "il primo" picks. */
  options?: { label: string; action: VoiceAction }[];
  toggle(): void;
  run(text: string): string;
  /** Handles a transcript as if it had been heard: parser or agent, caption and voice (tests, dev hook). */
  hear(text: string): Promise<void>;
  dismiss(): void;
  /** Stops the reply being spoken (Esc), without turning the mic off. False when nothing was playing. */
  hush(): boolean;
}

/** Listening stops by itself after this long without an understood command (privacy, battery). */
const IDLE_OFF_MS = 120_000;
let mic: Mic | undefined;
/** The chat and speech-to-text model names, from GET /api/voice: the journal records them with each turn. */
let models: { chat?: string; stt?: string } = {};
/** Bumped by every start and stop: a start or a transcription that outlives its session drops its result. */
let session = 0;
let queue = Promise.resolve();
let pending = 0;
let speaking = false;
let idle: ReturnType<typeof setTimeout> | undefined;
let hideError: ReturnType<typeof setTimeout> | undefined;
/** The agent turn in flight: hush() mutes the rest of its reply, and it is recorded as interrupted. */
let turnNow: { muted: boolean; spoke: boolean } | undefined;
/** The "wait after the reply" hint is shown once per listening session. */
let tailHinted = false;
/** The "pick your language" hint is shown once per listening session (#518). */
let languageHinted = false;
/** Cancels the agent turn in flight: stopping the mic stops its tools from moving the view. */
let turnAbort = new AbortController();
/** Cancels the pending "one moment" arming of the agent turn in flight (#70). */
let cancelAck: (() => void) | undefined;
/** Talking over a reply (#518): the reply is held while the clip is judged, then resumed or cut. */
const interrupter = createInterrupter({
  hold: holdSpeaking,
  resume: resumeSpeaking,
  speaking: isSpeaking,
  tooNoisy: () => flash('The speakers reach the microphone, so talking over a reply is off for now: lower the volume or use headphones. Esc stops a reply.'),
});
const interrupting = () => usePrefs.getState().voiceInterrupt && interrupter.enabled();

/**
 * The parser action for a transcript, from the store as it is now: a pending choice answers it, otherwise
 * the command parser reads it. One place builds the context for both run() and handle()'s routing.
 * Undefined when no workspace is loaded: there is nothing to act on.
 */
function parseNow(text: string): VoiceAction | undefined {
  const s = useStore.getState();
  const ws = s.workspace;
  if (!ws) return undefined;
  const options = useVoice.getState().options;
  const pick = options && pickOf(text);
  if (pick !== undefined && options![pick]) return options![pick].action;
  return parseCommand(text, { ws, tower: ws.towers[s.stack[s.stack.length - 1]], library: s.library });
}

/** What the guided tour (#275) needs from the session: the same speech, narration and caption as the rest. */
const tourDeps: TourDeps = {
  narrate: narrateLayer,
  say,
  drained,
  newReply,
  stopSpeaking,
  spoken: () => usePrefs.getState().voiceReplies,
  interruptible: interrupting,
  caption: (did) => useVoice.setState({ did }),
  keepAlive: armIdle,
  busy: () => speaking || pending > 0,
  narrateTower,
};

/**
 * During a tour, the controls mean the tour: "avanti" / "next" jump forward, "indietro" / "previous" back.
 * Anything else ends the tour, so it runs as it would with no tour. Returns what the tour said, or undefined
 * when the action is for execute (details, stop, a restarting start, or the tour just ended).
 */
function tourRoute(a: VoiceAction): string | undefined {
  if (!isTouring()) return undefined;
  if (a.kind === 'step') return tourControl(a.dir === 1 ? 'next' : 'previous');
  if (a.kind === 'back') return tourControl('previous');
  if (a.kind !== 'tour') stopTour();
  return undefined;
}

/** Runs an action on the screen and shows what it did; returns that text (NOT_UNDERSTOOD when nothing applied). */
function act(text: string, action: VoiceAction): string {
  const did = tourRoute(action) ?? execute(action, { stop, tour: tourDeps });
  useVoice.setState({ heard: text, did, options: action.kind === 'ambiguous' ? action.options : undefined, error: undefined });
  return did;
}

export const useVoice = create<VoiceState>((set, get) => ({
  status: 'off',
  toggle() {
    if (get().status !== 'off') return stop();
    void start();
  },
  run(text) {
    const action = parseNow(text);
    if (!action) return '';
    return act(text, action);
  },
  hear: (text) => handle(text, session),
  dismiss() {
    clearTimeout(hideError);
    set({ error: undefined, ...(get().status === 'off' && { suggestions: undefined }) });
  },
  hush() {
    // Esc ends a running tour and does nothing else: the tour's own speech stops with it.
    if (isTouring()) { stopTour(); set({ did: 'Tour stopped' }); return true; }
    const t = turnNow;
    if (!isSpeaking() && !(t?.spoke && !t.muted)) return false;
    cutReply();
    return true;
  },
}));

/**
 * Cuts the reply at once: the sound stops, and the turn still streaming says nothing more of it and stops its
 * stream (no later tool call may move the view), recorded as interrupted. A turn already recorded (its reply
 * still playing) is marked instead.
 */
function cutReply() {
  stopSpeaking();
  const t = turnNow;
  if (t) { t.muted = true; turnAbort.abort(); } else interrupted();
}

// A pending choice belongs to what was on screen when it was offered: moving anywhere else drops it.
useStore.subscribe((s, prev) => {
  if (s.stack === prev.stack && s.selected === prev.selected && s.focusedLayer === prev.focusedLayer && s.library === prev.library) return;
  if (useVoice.getState().options) useVoice.setState({ options: undefined });
});

// Autoplay blocked: the reply is still on the caption, and the user learns why it is silent.
onPlaybackBlocked((message) => flash(message));

const status = (): VoiceStatus => (speaking ? 'hearing' : pending ? 'thinking' : 'listening');

/** An error while listening: shown, then faded, without stopping the mic. */
function flash(error: string) {
  clearTimeout(hideError);
  useVoice.setState({ error });
  hideError = setTimeout(() => useVoice.setState({ error: undefined }), 8000);
}

/** A failure that ends listening (no key, no server, no mic): shown, then faded; the caption can close it too. */
function fail(error: string) {
  clearTimeout(hideError);
  useVoice.setState({ status: 'off', error });
  hideError = setTimeout(() => useVoice.setState({ error: undefined }), 8000);
}

/** Cancels the pending ack arming, if any: a turn has at most one timer, and a stop drops it. */
const disarmAck = () => { cancelAck?.(); cancelAck = undefined; };

async function start() {
  const set = useVoice.setState;
  const mine = ++session;
  // A fresh session: no count or queue left over from a stopped one (its fetch may still be in flight).
  pending = 0;
  queue = Promise.resolve();
  interrupter.reset();
  tailHinted = false;
  languageHinted = false;
  clearTimeout(hideError);
  set({ status: 'starting', error: undefined, did: undefined, heard: undefined });
  const res = await fetch('/api/voice').catch(() => undefined);
  const config = (res?.ok ? await res.json().catch(() => undefined) : undefined) as
    { cloud: boolean; agent?: string; decision?: string; threshold?: number; model?: string } | undefined;
  if (mine !== session) return; // stopped while asking
  models = { chat: config?.agent, stt: config?.model };
  set({ cloud: config?.cloud, agent: !!config?.agent, decideAt: config?.decision ? config.threshold : undefined });
  // What the user accepted from past reviews: aliases for the parser, notes for the agent.
  void loadMemory().then((m) => m && set({ suggestions: m.memory.pending.length || undefined }));
  if (!config) return fail(voiceUnavailable(res?.status));
  if (!config.cloud) return fail('Voice commands need OPENROUTER_API_KEY in ~/.config/flow-tower/.env (or the git-ignored .env in the flow-tower folder), then a restart.');
  try {
    const opened = await openMic({
      voice: () => { if (interrupting()) interrupter.voice(); },
      speaking: (on) => {
        // Half-duplex: our own reply in the speakers is not the user speaking.
        speaking = on && (interrupting() || !isSpeaking());
        if (!on) interrupter.speechEnd();
        if (mine === session) set({ status: status() });
      },
      clip: (audio, format, at) => {
        if (mine !== session) return; // the recorder's last clip can land just after a stop
        // Decided on when it was recorded, not when it would be transcribed: a clip recorded while the
        // reply played is the reply itself (laptop speakers), unless the user turned on interrupting by voice.
        if (!keepClip(at, interrupting())) {
          // Started just after the reply ended (not during it): the user was quick, tell them why it was missed.
          // During a tour the words that matter are the pause between layers, so the hint names that instead.
          if (!playedDuring(at, 0) && !tailHinted) {
            tailHinted = true;
            flash(isTouring() ? 'Speak in the pause after each layer, or press Esc to end the tour.' : 'Wait a moment after the reply, or press Esc to interrupt it.');
          }
          return;
        }
        interrupter.clip();
        pending++;
        set({ status: status() });
        // The upload starts at once; only what comes after the text waits its turn in the queue.
        const text = listen(audio, format, mine, at);
        queue = queue.then(async () => {
          const got = await text;
          if (!got) return;
          try {
            await handle(got.text, mine, { sttMs: got.out.ms, sttCost: got.out.cost, language: got.out.language }, at.to);
          } finally {
            if (got.settleAfter) interrupter.settle('real');
          }
        }).catch((err) => { if (mine === session) flash((err as Error).message); }).finally(() => {
          if (mine !== session) return;
          pending--;
          set({ status: status() });
        });
      },
      ended: () => {
        if (mine !== session) return;
        stop();
        fail('The microphone stopped (unplugged, or taken by another app).');
      },
    }, () => usePrefs.getState().voiceSensitivity, () => usePrefs.getState().voicePause);
    if (mine !== session) return opened.close(); // stopped while the permission prompt was open
    mic = opened;
    set({ status: 'listening' });
    // The acknowledgement phrases are cached before they are ever needed: they must already be there
    // when the first agent turn reaches ACK_DELAY_MS (#70). Only with spoken replies AND a server agent:
    // without one no turn reaches the ack, so warming would only hit a possibly-down TTS for nothing.
    const prefs = usePrefs.getState();
    if (prefs.voiceReplies && config.agent) warmAck(ackLanguage(undefined, prefs.voiceLanguage, navigator.language));
    armIdle();
  } catch (err) {
    if (mine === session) fail(`Microphone not available: ${(err as Error).message}`);
  }
}

function stop() {
  session++;
  turnAbort.abort();
  disarmAck();
  stopSpeaking();
  forget(); // one listening session is one conversation
  stopTour(); // the mic is off: a tour it was narrating ends with it
  clearAgentSearch();
  // Enough new turns in the journal: ask for suggestions now, decided later in Settings.
  void reviewIfDue().then((n) => { if (n) useVoice.setState({ suggestions: n }); });
  mic?.close();
  mic = undefined;
  speaking = false;
  interrupter.reset();
  clearTimeout(idle);
  clearTimeout(hideError);
  useVoice.setState({ status: 'off', options: undefined, error: undefined });
}

function armIdle() {
  clearTimeout(idle);
  idle = setTimeout(stop, IDLE_OFF_MS);
}

/**
 * Uploads a clip and judges its text as soon as it is back: noise is dropped, a words-over-reply cut stops the
 * reply here, and what remains is returned for handle(). Never rejects: the caller queues the result.
 */
async function listen(audio: Blob, format: string, mine: number, at: Recorded): Promise<{ text: string; out: Transcript; settleAfter?: true } | undefined> {
  try {
    const out = await upload(audio, format);
    if (mine !== session) return undefined; // stopped while transcribing: the command no longer applies
    const text = stripNoise(out.text);
    // Our own reply caught by the mic, or what Whisper writes for noise ("Grazie.", "Thank you."): dropped
    // before anything handles or journals it.
    if (!text || isEcho(text, at) || isHallucination(text)) { interrupter.settle('nothing'); return undefined; }
    if (usePrefs.getState().voiceLanguage === 'auto' && !languageHinted && otherScript(text)) {
      languageHinted = true;
      flash('Heard another language? Pick yours in Settings > Voice > Spoken language.');
    }
    // Over a reply: the speakers played it, or the reply is speaking while the user talks (with interrupting on).
    if (playedDuring(at, 0) || (isSpeaking() && interrupting())) {
      // A tour command ("avanti", "dettagli") interrupts the narration even though one word is no barge-in:
      // the tour is walked by these words, so they must land mid-sentence. Handled as any transcript after.
      const action = isTouring() ? parseNow(text) : undefined;
      // The reply stays held until handle() has run the tour command: tourControl() restarts the speech itself.
      if (action && isTourCommand(action)) return { text, out, settleAfter: true };
      // Real words stop the reply; a cough or "ok" does not. A turn still being written has not spoken: it is not cut.
      const kind = bargeIn(text);
      if (kind === 'ignore') { interrupter.settle('ignore'); return undefined; }
      stopTour();
      if (isSpeaking()) cutReply();
      // "basta" over a tour's narration ends the tour too, not just the reply.
      if (kind === 'stop') {
        useVoice.setState({ did: 'Stopped' });
        interrupter.settle('real');
        return undefined;
      }
      interrupter.settle('real');
      return { text, out };
    }
    interrupter.settle('real');
    return { text, out };
  } catch (err) {
    interrupter.settle('ignore');
    if (mine === session) flash((err as Error).message);
    return undefined;
  }
}

/**
 * Questions go to the agent; navigation the parser understands stays instant, and what it does not
 * understand goes to the agent too. Whisper writes something even for noise ("Grazie.", "Thank you."):
 * those name nothing, and only an understood command or an answer keeps the mic alive.
 */
/** What the journal keeps of a transcription (all optional: hear() passes none). */
interface Heard { sttMs?: number; sttCost?: number; language?: string }

async function handle(heard: string, mine: number, stt: Heard = {}, endOfSpeech?: number) {
  const heardAt = performance.now();
  judgeLast(heard); // "no, the other one" or "back" right after: the last turn was wrong
  // Aliases the user accepted from past reviews ("triaje" → "triage") apply before anything reads it.
  const text = applyAliases(heard);
  const s = useStore.getState();
  const tower = s.library ? undefined : s.stack[s.stack.length - 1];
  // Where the user was when they spoke (before the command moves anything): for the journal and its review.
  const layer = tower && s.focusedLayer !== undefined ? s.workspace?.towers[tower]?.layers[s.focusedLayer]?.id : undefined;
  const pref = usePrefs.getState().voiceLanguage;
  const lang = stt.language ?? (pref !== 'auto' ? pref : undefined);
  const context = {
    heard, tower, ...stt, language: lang,
    ...(layer && { layer }), ...(tower && s.selected && { node: s.selected }),
    ...(stt.sttMs !== undefined && { sttModel: models.stt }),
  };
  const { agent, options, decideAt } = useVoice.getState();
  // A numbered choice is waiting: "il primo" / "the second" answer it, not the agent.
  const picking = !!options && pickOf(text) !== undefined;
  // A whole fixed phrase the parser knows ("chiudi il file") is a command, not a question: it must stay
  // on the instant, free parser route even with an agent configured (#128).
  const fixed = !picking && isFixed(parseNow(text) ?? { kind: 'unknown' });
  if (!agent || picking || fixed || !wantsAgent(text)) {
    const did = useVoice.getState().run(text);
    if (did !== NOT_UNDERSTOOD || !agent) record({ ...context, route: picking ? 'pick' : 'parser', did, outcome: did === NOT_UNDERSTOOD ? 'not_understood' : 'done' });
    if (did !== NOT_UNDERSTOOD) return armIdle();
    if (!agent) return;
  }
  // The decision model (#518) settles what the parser left open: a sure action runs, a sure "ignore" is dropped.
  const onScreen = tower ? s.workspace?.towers[tower] : undefined;
  let verdict: Verdict | undefined;
  if (decideAt !== undefined && !picking && onScreen) {
    useVoice.setState({ heard: text, did: 'Thinking…', options: undefined });
    verdict = await decide(text, onScreen, decideAt);
    if (mine !== session) return;
    if (verdict.ignore) {
      useVoice.setState({ did: 'Not for me, I think: say it again if it was' });
      record({ ...context, route: 'decision', did: 'ignored', outcome: 'done', decision: verdict.log });
      return;
    }
    if (verdict.act) {
      const did = act(text, verdict.act);
      if (did !== NOT_UNDERSTOOD) {
        record({ ...context, route: 'decision', did, outcome: 'done', decision: verdict.log });
        return armIdle();
      }
    }
  }
  const agentContext = { ...context, model: models.chat, decision: verdict?.log };
  // A question sent to the agent while a tour runs ends the tour first: the agent's reply must not talk over it.
  stopTour();
  useVoice.setState({ heard: text, did: 'Thinking…', options: undefined });
  newReply();
  clearAgentSearch();
  turnAbort = new AbortController();
  const voice = usePrefs.getState().voiceReplies;
  const t = { muted: false, spoke: false };
  turnNow = t;
  // The cached "one moment" (#70): ack.ts owns phrases/cache and arms the one timer ACK_DELAY_MS after
  // the END OF SPEECH (the transcription must not eat into the silence gap). Only with spoken replies.
  let acked = false;
  disarmAck();
  // live: nothing spoken yet, not hushed, still the current turn; acked only once the sound starts.
  if (voice) {
    cancelAck = armAck({
      endOfSpeech, language: ackLanguage(stt.language, usePrefs.getState().voiceLanguage, navigator.language),
      live: () => mine === session && turnNow === t && !t.muted && !t.spoke && !turnAbort.signal.aborted,
      onPlay: () => { acked = true; },
    });
  }
  const live = (did: string) => { if (mine === session) useVoice.setState({ did }); };
  // Streamed: the caption shows each tool step and then the reply as it is written; each finished
  // sentence is spoken while the next one is still being generated.
  let turn;
  try {
    turn = await converse(text, {
      step: live,
      text: live,
      sentence: (s, tools) => { if (voice && mine === session && !t.muted) { disarmAck(); t.spoke = true; say(s, () => followSentence(s, tools)); } },
    }, turnAbort.signal, notesForAgent());
  } catch (err) {
    disarmAck();
    if (turnNow === t) turnNow = undefined;
    if (t.muted && mine === session) { // Esc while it was still being written
      useVoice.setState({ did: 'Stopped' });
      record({ ...agentContext, route: 'agent', did: 'stopped (Esc)', outcome: 'interrupted' });
      return;
    }
    if (mine === session) {
      useVoice.setState({ did: `No answer: ${(err as Error).message}` });
      record({ ...agentContext, route: 'agent', did: (err as Error).message, outcome: 'error' });
    }
    return;
  }
  if (mine !== session) { if (turnNow === t) turnNow = undefined; disarmAck(); return; }
  useVoice.setState({ did: turn.reply });
  rememberReply(turn.reply);
  armIdle();
  // Time to first audio: what the user waits in silence (the ack counts, and it is the number the
  // caption's "first audio" has always meant). The last sentence may still be on its way to the speech
  // model, so the entry waits for it (the next transcript waits in the queue anyway).
  const audioAt = voice && !t.muted ? await firstAudio() : undefined;
  // Time to the first real sentence: what the LLM and the synthesis took, the ack excluded (#70).
  const answerAt = voice && !t.muted && t.spoke ? await firstAnswerAudio() : undefined;
  if (turnNow === t) turnNow = undefined;
  disarmAck();
  record({
    ...agentContext, route: 'agent', did: turn.reply, outcome: t.muted ? 'interrupted' : 'done', tools: turn.tools, ms: turn.ms, cost: turn.cost,
    ...(audioAt !== undefined && { firstAudioMs: Math.round(audioAt - heardAt) }),
    ...(answerAt !== undefined && { firstAnswerMs: Math.round(answerAt - heardAt) }),
    ...(acked ? { ack: true } : {}),
  });
}

