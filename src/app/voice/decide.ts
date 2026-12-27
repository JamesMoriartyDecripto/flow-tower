import type { ResolvedTower } from '../../core/types';
import type { TraceJob } from '../../core/trace';
import { MAX_HEARD, MAX_LAST, MAX_TARGETS, targetsOf, type Decision, type DecisionSpace } from '../../core/voice-intents';
import { traceTargetsOf, type JobNames } from '../../core/voice-trace-intents';
import { nodeTypeOf, norm, type VoiceAction } from './commands';
import type { TraceVoice } from './trace-commands';
import type { Turn } from './journal';
import { eventsOf, tracksOf } from '../trace/view';

/** Proves a request comes from this page: src/server/voice.ts refuses POSTs without it. */
const VOICE_HEADER = 'x-flow-tower-voice';
/** An "ignore" is only trusted at this probability or more, whatever the threshold says. */
export const IGNORE_MIN = 0.9;
/** The floor when the app just spoke: a doubtful transcript then is more likely a follow-up to its answer, so an ignore must be near certain. */
const IGNORE_AFTER_REPLY = 0.97;
export const DECIDE_TIMEOUT_MS = 2500;
/** A reply this old no longer counts as what the app just said (an objection comes right after it). */
const LAST_REPLY_MS = 120_000;

let lastReply: { text: string; at: number } | undefined;

/** Remembers the agent's answer as it is captioned, so the next transcript can be read as an objection to it (#518). */
export function rememberReply(text: string) {
  lastReply = { text, at: Date.now() };
}

/** The last answer, when it is recent enough to be what the user is answering. */
function recentReply(): string | undefined {
  return lastReply && Date.now() - lastReply.at < LAST_REPLY_MS ? lastReply.text.slice(0, MAX_LAST) : undefined;
}

export interface Verdict {
  act?: VoiceAction | TraceVoice;
  ignore?: boolean;
  log?: Turn['decision'];
}

/** The `layer_<n>` or node key a decision names, as the action the parser would have given. */
function targetAction(target: string, tower: ResolvedTower): VoiceAction | undefined {
  const layer = /^layer_(\d+)$/.exec(target);
  if (layer) {
    const index = Number(layer[1]) - 1;
    return index >= 0 && index < tower.layers.length ? { kind: 'layer', index } : undefined;
  }
  const hit = tower.layers.some((l) => l.nodes.some((n) => n.key === target));
  return hit ? { kind: 'node', tower: tower.id, key: target } : undefined;
}

/** The index of the layer a decision names; 'here' when it names no layer that exists. */
function layerOf(target: string, tower: ResolvedTower): number | 'here' {
  const action = targetAction(target, tower);
  return action?.kind === 'layer' ? action.index : 'here';
}

/** The node types named in the words of the transcript, each once, in the order said. */
function typesIn(text: string): VoiceAction | undefined {
  const only = [...new Set(norm(text).split(' ').map(nodeTypeOf).filter((t) => t !== undefined))];
  return only.length ? { kind: 'types', only } : undefined;
}

const ITALIAN_WORDS = new Set(['il', 'lo', 'la', 'le', 'gli', 'un', 'una', 'per', 'di', 'del', 'della', 'nella', 'mi', 'fammi', 'fai', 'portami', 'raccontami', 'raccontandomela', 'spiegami', 'giro', 'torre', 'visita', 'panoramica', 'tutta', 'questa', 'livello', 'livelli', 'nodo', 'nodi', 'spiega', 'spieghi', 'raccontaci']);

/** The language of a tour the decision model started: Italian when any word of the transcript is one of its words. */
export function tourLanguage(text: string): 'it' | 'en' {
  return norm(text).split(' ').some((w) => ITALIAN_WORDS.has(w)) ? 'it' : 'en';
}

/** The parser action a decision stands for; undefined when it names nothing the app can do. */
export function toAction(d: Decision, text: string, tower: ResolvedTower): VoiceAction | undefined {
  switch (d.action) {
    case 'go_to_layer':
    case 'go_to_node': return targetAction(d.target, tower);
    case 'overview': return { kind: 'overview' };
    case 'back': return { kind: 'back' };
    case 'library': return { kind: 'library' };
    case 'map_view': return { kind: 'view', view: 'map' };
    case 'tower_view': return { kind: 'view', view: 'tower' };
    case 'open_node_file': {
      const target = targetAction(d.target, tower);
      return target?.kind === 'node' ? { kind: 'its-file', index: 0, node: target.key } : { kind: 'its-file', index: 0 };
    }
    case 'close_file': return { kind: 'close-file' };
    case 'next': return { kind: 'step', dir: 1, what: 'auto' };
    case 'previous': return { kind: 'step', dir: -1, what: 'auto' };
    case 'scroll_down': return { kind: 'scroll', to: 'down' };
    case 'scroll_up': return { kind: 'scroll', to: 'up' };
    case 'filter_types': return typesIn(text);
    case 'show_all_types': return { kind: 'types' };
    case 'guided_tour': return { kind: 'tour', op: 'start', said: text, lang: tourLanguage(text), overview: true };
    case 'tour_every_node': return { kind: 'tour', op: 'start', said: text, lang: tourLanguage(text) };
    case 'explain_layer': return { kind: 'tour', op: 'start', said: text, lang: tourLanguage(text), layer: layerOf(d.target, tower) };
    case 'mic_off': return { kind: 'mic-off' };
    case 'ask_agent':
    case 'ignore': return undefined;
  }
}

interface Answer extends Decision { ms?: number; cost?: number; model?: string }

/** The names a decision can use in a job: its phases with their run counts, and its roles. */
function jobNames(job: TraceJob): JobNames {
  return {
    phases: job.phases.map((p) => ({ name: p.name, runs: p.events.filter((e) => e.run).length })),
    roles: tracksOf(eventsOf(job)),
  };
}

/** The parser action a Trace decision stands for; undefined when it names nothing the job has. */
export function toTraceAction(d: Decision, job: JobNames): VoiceAction | undefined {
  const phase = /^phase_(\d+)$/.exec(d.target);
  switch (d.action) {
    case 'go_to_phase': {
      const index = phase ? Number(phase[1]) - 1 : -1;
      return index >= 0 && index < job.phases.length ? { kind: 'trace', op: 'phase', index } : undefined;
    }
    case 'only_role': {
      const role = d.target.startsWith('role_') ? d.target.slice('role_'.length) : undefined;
      return role !== undefined && job.roles.includes(role) ? { kind: 'trace', op: 'only_role', role } : undefined;
    }
    case 'next': return { kind: 'trace', op: 'next' };
    case 'previous': return { kind: 'trace', op: 'previous' };
    case 'next_phase': return { kind: 'trace', op: 'next_phase' };
    case 'previous_phase': return { kind: 'trace', op: 'previous_phase' };
    case 'next_problem': return { kind: 'trace', op: 'next_problem' };
    case 'replay': return { kind: 'trace', op: 'replay' };
    case 'pause': return { kind: 'trace', op: 'pause' };
    case 'whole_job': return { kind: 'trace', op: 'whole' };
    case 'back': return { kind: 'trace', op: 'back' };
    case 'open_trace': return { kind: 'space', space: 'trace' };
    case 'open_analysis': return { kind: 'space', space: 'analysis' };
    case 'open_tower': return { kind: 'space', space: 'tower' };
    case 'library': return { kind: 'library' };
    case 'mic_off': return { kind: 'mic-off' };
    case 'all_roles': return { kind: 'trace', op: 'all_roles' };
    default: return undefined;
  }
}

/**
 * Asks the decision model what the transcript means for this tower (POST /api/voice/decide). Any failure
 * (network, timeout, refusal, a bad answer, too many targets to name) gives an empty verdict: the caller
 * then hands the transcript to the agent as before.
 */
export function decide(text: string, tower: ResolvedTower, threshold: number, signal?: AbortSignal): Promise<Verdict> {
  return ask(text, targetsOf(tower), 'tower', threshold, signal, (d) => toAction(d, text, tower));
}

/** The same question about one recorded job in Trace and Analysis: the answer maps to the job's own ops. */
export function decideTrace(text: string, job: TraceJob, threshold: number, signal?: AbortSignal): Promise<Verdict> {
  const names = jobNames(job);
  return ask(text, traceTargetsOf(names), 'trace', threshold, signal, (d) => toTraceAction(d, names));
}

async function ask(
  text: string,
  targets: Record<string, string>,
  space: DecisionSpace,
  threshold: number,
  signal: AbortSignal | undefined,
  actOf: (d: Decision) => Verdict['act'],
): Promise<Verdict> {
  if (Object.keys(targets).length > MAX_TARGETS) return {};
  const timeout = AbortSignal.timeout(DECIDE_TIMEOUT_MS);
  // AbortSignal.any: Chrome 116, Safari 17.4, Firefox 124. Older browsers keep the timeout alone.
  const abort = signal && AbortSignal.any ? AbortSignal.any([signal, timeout]) : timeout;
  const started = performance.now();
  const last = recentReply();
  try {
    const r = await fetch('/api/voice/decide', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [VOICE_HEADER]: '1' },
      body: JSON.stringify({ heard: text.slice(0, MAX_HEARD), targets, last, space }),
      signal: abort,
    });
    if (!r.ok) return {};
    const out = (await r.json()) as Answer;
    if (typeof out.p !== 'number' || typeof out.action !== 'string') return {};
    const log = {
      model: out.model ?? '', action: out.action, target: out.target, p: out.p,
      ms: Math.round(performance.now() - started), cost: out.cost, threshold,
    };
    const verdict: Verdict = { log };
    const ignoreMin = last ? IGNORE_AFTER_REPLY : IGNORE_MIN;
    if (out.action === 'ignore' && out.p >= Math.max(threshold, ignoreMin)) verdict.ignore = true;
    if (out.p >= threshold) verdict.act = actOf(out);
    return verdict;
  } catch {
    return {};
  }
}
