import type { ResolvedTower } from './types.ts';
import { TRACE_INTENTS, type TraceIntent } from './voice-trace-intents.ts';

export { MAX_TARGETS } from './voice-trace-intents.ts';

export const INTENTS = {
  go_to_layer: 'Move to one layer of the tower, by number, name or description',
  go_to_node: 'Move to or open one node, by name (often misspelled) or description',
  overview: 'Show the whole tower',
  back: 'Go back one step',
  map_view: 'Switch to the 2D map view',
  tower_view: 'Switch to the 3D tower view',
  library: 'Open the library of projects',
  open_node_file: 'Open or show the files, links or Files tab of the selected node',
  enter_sub_tower: 'Go inside, enter or open the sub-tower (the tower inside a node) of the selected node, or of a named one',
  close_file: 'Close the file that is open',
  next: 'Go to the next item',
  previous: 'Go to the previous item',
  scroll_down: 'Scroll down in the open file',
  scroll_up: 'Scroll up in the open file',
  filter_types: 'Show only some types of node',
  show_all_types: 'Show all node types again',
  guided_tour: 'Explain or present the whole tower in general, or its layers one after the other, without going into every node',
  tour_every_node: 'Explain the whole tower in full detail, node by node: only when the user asks for every node',
  explain_layer: 'Explain, present or walk through one whole layer, or the nodes of a layer one by one',
  mic_off: 'Turn the microphone off',
  ask_agent: 'A question, a comparison, an explanation of one node or file, an objection to what the app just said, a remark on it, a check of it, a complaint that the app did not hear, or a request with several parts: needs a written answer',
  ignore: 'Noise, thanks, video subtitles, or speech to somebody else, not a remark on the last answer of the app',
} as const;

export type Intent = keyof typeof INTENTS;

export const MAX_HEARD = 500;
export const MAX_LAST = 300;
export const NO_TARGET = 'none';

/** The words speech-to-text garbles for the node, so a decision reads them as the node (#518). */
export const MISHEARD = 'The word "nodo" is often misheard as "video", "mondo", "modo", "ruolo" or "nuovo", and "questo nodo" as "questionare": read those as the node when that makes sense.';

/** The space a decision is about: the tower, or one recorded job in Trace and Analysis. */
export type DecisionSpace = 'tower' | 'trace';

const SPACES: Record<DecisionSpace, { say: string; intents: Record<string, string>; named: string }> = {
  tower: {
    say: `The state is what the microphone heard from a user of Flow Tower, an app that shows a system as a 3D tower of layers and nodes. Speech-to-text often garbles words. ${MISHEARD} The user speaks Italian or English.`,
    intents: INTENTS,
    named: 'layer or node',
  },
  trace: {
    say: 'The state is what the microphone heard from a user of Flow Tower, an app that shows one recorded job as phases, runs and roles over a time bar. Speech-to-text often garbles words. The user speaks Italian or English.',
    intents: TRACE_INTENTS,
    named: 'phase or role',
  },
};
const DESCRIPTION_CHARS = 70;

/** Every layer and node a user can name, keyed the way a decision answers: `none`, `layer_<n>`, or a node key. */
export function targetsOf(tower: ResolvedTower): Record<string, string> {
  const out: Record<string, string> = { [NO_TARGET]: 'No layer or node is named or described' };
  tower.layers.forEach((layer, i) => {
    const n = i + 1;
    out[`layer_${n}`] = `Layer ${n}: ${layer.title}`;
    for (const node of layer.nodes) {
      const detail = (node.description || node.agent?.name || '').slice(0, DESCRIPTION_CHARS);
      out[node.key] = `Node "${node.label}" (${node.type}) in layer ${n}.${detail ? ` ${detail}` : ''}`;
    }
  });
  return out;
}

/** A text as the decision model reads it: double quotes become single, and runs of whitespace one space. */
const quoted = (text: string) => text.replace(/"/g, "'").replace(/[\s\p{Cc}]+/gu, ' ');

/**
 * The two questions a decision model answers about one heard utterance: which action, and which target.
 * `last` is what the app said just before, so an objection to it reads as one.
 */
export function decisionQuestions(heard: string, targets: Record<string, string>, last?: string, space: DecisionSpace = 'tower') {
  const heardState = `Heard: "${quoted(heard)}"`;
  const { say, intents, named } = SPACES[space];
  return {
    state: last ? `The app just said: "${quoted(last)}"\n${heardState}` : heardState,
    questions: {
      action: { type: 'choice', instructions: `${say} Which action does the user want?`, criteria: intents },
      target: { type: 'choice', instructions: `${say} Which ${named} does the user name or describe?`, criteria: targets },
    },
  };
}

export interface Decision {
  action: Intent | TraceIntent;
  target: string;
  p: number;
}

/** Reads the model's answers; undefined when one is missing, the action is unknown, or a probability is not 0 to 1. */
export function readDecision(answers: unknown, space: DecisionSpace = 'tower'): Decision | undefined {
  const action = readAnswer(answers, 'action');
  const target = readAnswer(answers, 'target');
  if (!action || !target || !isAction(action.choice, space)) return undefined;
  const bothNeeded = BOTH_NEEDED.has(action.choice);
  return { action: action.choice, target: target.choice, p: bothNeeded ? Math.min(action.p, target.p) : action.p };
}

function isAction(choice: string, space: DecisionSpace): choice is Intent | TraceIntent {
  return Object.hasOwn(SPACES[space].intents, choice);
}

/** The actions that name a target, so they need the target's probability too. */
const BOTH_NEEDED = new Set(['go_to_layer', 'go_to_node', 'enter_sub_tower', 'go_to_phase', 'only_role']);

function readAnswer(answers: unknown, key: string): { choice: string; p: number } | undefined {
  const answer = (answers as Record<string, unknown> | null | undefined)?.[key];
  if (!answer || typeof answer !== 'object') return undefined;
  const { choice, probabilities, confidence } = answer as { choice?: unknown; probabilities?: Record<string, unknown>; confidence?: unknown };
  if (typeof choice !== 'string') return undefined;
  const p = probabilities?.[choice] ?? confidence;
  if (typeof p !== 'number' || !Number.isFinite(p) || p < 0 || p > 1) return undefined;
  return { choice, p };
}
