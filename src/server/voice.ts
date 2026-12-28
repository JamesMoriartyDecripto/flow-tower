import type { IncomingMessage, ServerResponse } from 'node:http';
import { crossSite, isJson } from './guard.ts';
import { learningRoutes, type LearningDeps } from './voice-learning.ts';
import { decisionQuestions, MAX_HEARD, MAX_LAST, MAX_TARGETS, readDecision } from '../core/voice-intents.ts';

export const OPENROUTER = 'https://openrouter.ai/api/v1';
export const OPENROUTER_STT = `${OPENROUTER}/audio/transcriptions`;
/**
 * Defaults picked on 2026-12-25 (examples/voice-commands/options/llm-intent.md): fast, cheap, multilingual, zero data retention.
 */
export const VOICE_DEFAULTS = {
  stt: 'openai/whisper-large-v3-turbo',
  sttProvider: 'groq',
  chat: 'meta/muse-ember-1.1',
  effort: 'minimal',
  tts: 'google/gemini-3.8-flash-lite-tts',
  /** A calm male Google voice; it speaks every language the model knows, so the reply follows the user's language. */
  voice: 'Charon',
  decision: 'google/gemini-decision-2',
  threshold: 0.7,
};
export const EFFORTS = ['none', 'minimal', 'low', 'medium', 'high'] as const;
const FORMATS = new Set(['webm', 'ogg', 'm4a', 'wav', 'mp3']);
/** Sent by the app's own page. No simple (preflight-free) request can carry a custom header. */
export const VOICE_HEADER = 'x-flow-tower-voice';
/** Upstream calls at once (a turn overlaps transcription, a streamed chat and a few sentences of speech): a loop cannot run up the bill. */
const MAX_IN_FLIGHT = 6;
/** Per route: a spoken command is ~10 KB of Opus; a conversation a few KB of JSON; a reply a few sentences. */
const LIMITS = { stt: 2_000_000, chat: 256_000, speak: 8_000, decide: 128_000 } as const;
const MAX_REPLY_CHARS = 800;
/** Google speech models take their delivery in `instructions`, and answer only in wav or pcm (not mp3). */
const SPEECH_STYLE = 'Calm, confident and friendly, at a natural pace.';
const MAX_TARGET_CHARS = 200;
/** A chat step answers in a few sentences by default; a caller that writes more (the tour's narration) asks up to the cap. */
const CHAT_MAX_TOKENS = 500;
const CHAT_MAX_TOKENS_LIMIT = 2400;

export interface VoiceConfig {
  /** OPENROUTER_API_KEY. It stays on this server: the browser never sees it. */
  key?: string;
  /** Speech-to-text model (kept as `model` for the transcription-only callers). */
  model: string;
  chatModel?: string;
  chatEffort?: string;
  ttsModel?: string;
  voice?: string;
  /** Route only to providers that keep no data (OpenRouter `provider.zdr`). */
  zdr: boolean;
  /** The decision model that picks an action and a target; 'off' turns it down. */
  decisionModel?: string;
  decisionThreshold?: number;
  fetch?: typeof fetch;
  /** The voice journal and memory (#68); without it, those routes are not mounted. */
  learning?: Pick<LearningDeps, 'store' | 'names'>;
}

interface Route {
  limit: number;
  /** Works without OPENROUTER_API_KEY: nothing goes upstream. */
  keyless?: boolean;
  get?(res: ServerResponse): void;
  run(res: ServerResponse, body: Record<string, unknown>, signal: AbortSignal): Promise<void>;
}

/**
 * The voice server, all through OpenRouter with the key kept here:
 * - GET  /api/voice        → { cloud, model, agent, tts }: what is configured (never the key);
 * - POST /api/voice        { audio: base64, format, language? } → { text, ms, cost }   speech to text;
 * - POST /api/voice/chat   { messages, tools, answer?, stream? } → { message, ms, cost } one LLM step, or its SSE stream;
 * - POST /api/voice/speak  { text }                             → audio                 the spoken reply;
 * - POST /api/voice/decide { heard, targets }                   → { action, target, p, ms, cost, model } the decision model's pick;
 * - /api/voice/journal, /memory, /review: the voice journal and what it learned (voice-learning.ts).
 * Each call spends the user's key, so only this app's page gets through: exact JSON content type,
 * no cross-site Origin, and the custom VOICE_HEADER (src/server/guard.ts).
 */
export function voiceHandler(cfg: VoiceConfig) {
  const call = cfg.fetch ?? fetch;
  const chatModel = cfg.chatModel ?? VOICE_DEFAULTS.chat;
  // A model other than the default keeps its own reasoning effort unless the config names one it accepts.
  const chosenEffort = EFFORTS.find((e) => e === cfg.chatEffort);
  const effort = chosenEffort ?? (chatModel === VOICE_DEFAULTS.chat ? VOICE_DEFAULTS.effort : undefined);
  const ttsModel = cfg.ttsModel ?? VOICE_DEFAULTS.tts;
  // The default voice exists only on the default model: an ElevenLabs model needs its own voice.
  const voice = cfg.voice ?? (cfg.ttsModel?.startsWith('elevenlabs/') ? 'alice' : VOICE_DEFAULTS.voice);
  const decisionModel = cfg.decisionModel === 'off' ? undefined : (cfg.decisionModel ?? VOICE_DEFAULTS.decision);
  const decisionThreshold = isUnitNumber(cfg.decisionThreshold) ? cfg.decisionThreshold : VOICE_DEFAULTS.threshold;
  const provider = cfg.zdr ? { zdr: true } : undefined;
  // A preference, not a pin: OpenRouter skips the provider when it does not serve the model.
  const transcribeProvider = { ...(cfg.zdr && { zdr: true }), order: [VOICE_DEFAULTS.sttProvider] };
  // Prompt caching is opt-in per request and only Claude models honour it here: cache reads cost 0.1x, writes 1.25x.
  const cacheControl = (model: string) => (model.startsWith('anthropic/') ? { cache_control: { type: 'ephemeral' } } : {});
  let inFlight = 0;

  const upstream = (path: string, body: object, client?: AbortSignal) => call(`${OPENROUTER}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.key}`, 'Content-Type': 'application/json', 'X-Title': 'Flow Tower' },
    body: JSON.stringify(body),
    signal: AbortSignal.any([AbortSignal.timeout(30_000), ...(client ? [client] : [])]),
  });
  const failed = async (res: ServerResponse, r: Response) => {
    const out = (await r.json().catch(() => ({}))) as { error?: { message?: string } };
    json(res, 502, { error: `OpenRouter ${r.status}: ${out.error?.message ?? 'request failed'}` });
  };

  const routes: Record<string, Route> = {
    '/': {
      limit: LIMITS.stt,
      async run(res, { audio, format, language }, signal) {
        if (typeof audio !== 'string' || !audio || typeof format !== 'string' || !FORMATS.has(format)) {
          return json(res, 400, { error: `send { audio: base64, format: ${[...FORMATS].join(' | ')} }` });
        }
        const started = Date.now();
        const r = await upstream('/audio/transcriptions', {
          model: cfg.model,
          input_audio: { data: audio, format },
          ...(typeof language === 'string' && /^[a-z]{2}$/.test(language) ? { language } : {}),
          provider: transcribeProvider,
        }, signal);
        if (!r.ok) return failed(res, r);
        const out = (await r.json()) as { text?: string; language?: unknown; usage?: { cost?: number } };
        json(res, 200, {
          text: (out.text ?? '').trim(), ms: Date.now() - started, cost: out.usage?.cost,
          // The detected language, when the provider reports it (journaled with the turn).
          ...(typeof out.language === 'string' && /^[a-z]{2,3}$/i.test(out.language) && { language: out.language.toLowerCase() }),
        });
      },
    },
    '/chat': {
      limit: LIMITS.chat,
      async run(res, { messages, tools, answer, stream, max_tokens }, signal) {
        if (!Array.isArray(messages) || !messages.length || messages.length > 60 || !Array.isArray(tools) || tools.length > 20) {
          return json(res, 400, { error: 'send { messages: [...] (max 60), tools: [...] (max 20) }' });
        }
        // Checked as a whole number: a fraction or a string would reach the provider and fail there, far from the cause.
        if (max_tokens !== undefined && !(Number.isInteger(max_tokens) && (max_tokens as number) >= 1 && (max_tokens as number) <= CHAT_MAX_TOKENS_LIMIT)) {
          return json(res, 400, { error: `max_tokens must be an integer from 1 to ${CHAT_MAX_TOKENS_LIMIT}` });
        }
        const started = Date.now();
        const r = await upstream('/chat/completions', {
          model: chatModel, messages, tools, max_tokens: max_tokens ?? CHAT_MAX_TOKENS,
          ...(effort && { reasoning: { effort } }),
          // The breakpoint trails the last cacheable block and moves forward as the conversation grows (https://openrouter.ai/docs/guides/best-practices/prompt-caching).
          ...cacheControl(chatModel),
          // The last step of a turn must answer with what it has: no more tool calls. The meta/ endpoint refuses 'none', so it gets 'auto' (the page ignores a call on the last step).
          tool_choice: answer === true && !chatModel.startsWith('meta/') ? 'none' : 'auto',
          // Only providers that support every parameter sent (tools above all), and keep no data.
          provider: { ...provider, require_parameters: true },
          // Streamed: the page shows the reply as it is written and speaks its first sentence early.
          ...(stream === true && { stream: true, usage: { include: true } }),
        }, signal);
        if (!r.ok) return failed(res, r);
        if (stream === true && r.body) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/event-stream');
          res.setHeader('Cache-Control', 'no-store');
          for await (const chunk of r.body as unknown as AsyncIterable<Uint8Array>) res.write(chunk);
          return void res.end();
        }
        const out = (await r.json()) as { choices?: { message?: unknown }[]; usage?: { cost?: number } };
        json(res, 200, { message: out.choices?.[0]?.message ?? { role: 'assistant', content: '' }, ms: Date.now() - started, cost: out.usage?.cost });
      },
    },
    '/decide': {
      limit: LIMITS.decide,
      async run(res, { heard, targets, last, space }, signal) {
        if (!decisionModel) return json(res, 503, { error: 'the decision model is off' });
        const texts = readTargets(targets);
        if (typeof heard !== 'string' || !heard || heard.length > MAX_HEARD || !texts) {
          return json(res, 400, { error: `send { heard: text (1 to ${MAX_HEARD} characters), targets: { key: text } (1 to ${MAX_TARGETS} entries), last?: text (up to ${MAX_LAST} characters) }` });
        }
        if (last !== undefined && (typeof last !== 'string' || last.length > MAX_LAST)) {
          return json(res, 400, { error: `last must be text of up to ${MAX_LAST} characters` });
        }
        const where = space ?? 'tower';
        if (where !== 'tower' && where !== 'trace') return json(res, 400, { error: 'space must be tower or trace' });
        const started = Date.now();
        const r = await upstream('/decisions', { model: decisionModel, ...decisionQuestions(heard, texts, last as string | undefined, where), ...(provider && { provider }) }, signal);
        if (!r.ok) return failed(res, r);
        const out = (await r.json()) as { answers?: unknown; usage?: { cost?: number } };
        const decision = readDecision(out.answers, where);
        if (!decision) return json(res, 502, { error: 'the decision model sent no readable answer' });
        json(res, 200, { ...decision, ms: Date.now() - started, cost: out.usage?.cost, model: decisionModel });
      },
    },
    '/speak': {
      limit: LIMITS.speak,
      async run(res, { text }, signal) {
        if (typeof text !== 'string' || !text.trim()) return json(res, 400, { error: 'send { text }' });
        const google = ttsModel.startsWith('google/');
        const r = await upstream('/audio/speech', {
          model: ttsModel, voice, input: text.slice(0, MAX_REPLY_CHARS),
          ...(google ? { response_format: 'wav', instructions: SPEECH_STYLE } : { response_format: 'mp3' }),
          ...(provider && { provider }),
        }, signal);
        if (!r.ok) return failed(res, r);
        res.statusCode = 200;
        res.setHeader('Content-Type', google ? 'audio/wav' : 'audio/mpeg');
        res.setHeader('Cache-Control', 'no-store');
        res.end(Buffer.from(await r.arrayBuffer()));
      },
    },
    ...(cfg.learning && learningRoutes({
      ...cfg.learning,
      send: json,
      complete: (body) => upstream('/chat/completions', { model: chatModel, ...(effort && { reasoning: { effort } }), ...body, provider: { ...provider, require_parameters: true } }),
    })),
  };

  return async (req: IncomingMessage, res: ServerResponse) => {
    const route = routes[(req.url ?? '/').split('?')[0].replace(/\/$/, '') || '/'];
    if (!route) return json(res, 404, { error: 'unknown voice route' });
    // Reads are personal too (memory, stats): only this page, like the other read endpoints.
    if (req.method === 'GET' && crossSite(req)) return json(res, 403, { error: 'cross-site requests are refused' });
    if (req.method === 'GET') return route.get ? route.get(res) : json(res, 200, { cloud: !!cfg.key, model: cfg.model, agent: chatModel, effort, tts: ttsModel, journal: !!cfg.learning, decision: decisionModel, threshold: decisionThreshold });
    if (req.method !== 'POST') return json(res, 405, { error: 'use GET or POST' });
    if (!isJson(req)) return json(res, 415, { error: 'content-type must be application/json' });
    if (crossSite(req) || req.headers[VOICE_HEADER] !== '1') return json(res, 403, { error: 'only the Flow Tower page can use /api/voice' });
    if (!cfg.key && !route.keyless) return json(res, 503, { error: 'Voice commands need OPENROUTER_API_KEY: put it in ~/.config/flow-tower/.env (or, as a fallback, the git-ignored .env in the flow-tower folder) or the environment, then restart.' });

    // Reserved before the body is read, so parallel requests cannot each buffer a body first.
    if (inFlight >= MAX_IN_FLIGHT) return json(res, 429, { error: 'too many voice requests at once' });
    inFlight++;
    // The page closing the connection before the answer is complete cancels the upstream call, freeing its slot.
    const gone = new AbortController();
    res.on('close', () => { if (!res.writableFinished) gone.abort(); });
    try {
      let body: Record<string, unknown>;
      try {
        body = JSON.parse(await readBody(req, route.limit));
      } catch (err) {
        return json(res, (err as Error).message === 'too large' ? 413 : 400, { error: `body must be JSON under ${route.limit} bytes` });
      }
      await route.run(res, body ?? {}, gone.signal);
    } catch (err) {
      if (!gone.signal.aborted) json(res, 502, { error: `OpenRouter unreachable: ${(err as Error).message}` });
    } finally {
      inFlight--;
    }
  };
}

function isUnitNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
}

/** The target texts, each cut to MAX_TARGET_CHARS; undefined unless there are 1 to MAX_TARGETS entries and all are strings. */
function readTargets(v: unknown): Record<string, string> | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const entries = Object.entries(v);
  if (!entries.length || entries.length > MAX_TARGETS) return undefined;
  const out: Record<string, string> = {};
  for (const [key, text] of entries) {
    if (typeof text !== 'string') return undefined;
    out[key] = text.slice(0, MAX_TARGET_CHARS);
  }
  return out;
}

function readBody(req: IncomingMessage, max: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > max) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function json(res: ServerResponse, status: number, body: unknown) {
  if (res.writableEnded) return;
  // A stream that failed halfway (upstream dropped after the headers went out): end what was sent.
  if (res.headersSent) return void res.end();
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}
