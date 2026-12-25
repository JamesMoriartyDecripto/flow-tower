import type { ResolvedTower } from '../../core/types';
import type { ToolDef } from './tools';
import { askTool, capSpoken, firstSentence } from './narrate';

/** What the whole tower says aloud: an intro, then one sentence for each layer, in order. */
export interface TowerNarration { intro: string; layers: string[] }

/** The brief cuts the tower's and each layer's description: the model needs the gist, not the whole page. */
const TOWER_DESCRIPTION_MAX = 600;
const LAYER_DESCRIPTION_MAX = 300;
/** Eight to ten short sentences of tool arguments for a 14-layer tower: 953 tokens were used, so 2400 leaves room. */
const TOWER_MAX_TOKENS = 2400;

export const TOWER_TOOL: ToolDef = {
  type: 'function',
  function: {
    name: 'narrate_tower',
    description: 'Narrate the whole tower for the spoken explanation: an intro, then one sentence per layer.',
    parameters: {
      type: 'object',
      properties: {
        intro: { type: 'string', description: 'One spoken sentence, at most 20 words, on what the whole system does.' },
        layers: {
          type: 'array',
          description: 'One line per layer, in the order given.',
          items: {
            type: 'object',
            properties: {
              layer: { type: 'integer', description: 'The layer number, as given.' },
              sentence: { type: 'string', description: 'One spoken sentence, at most 18 words, on what the layer is for.' },
            },
            required: ['layer', 'sentence'],
            additionalProperties: false,
          },
        },
      },
      required: ['intro', 'layers'],
      additionalProperties: false,
    },
  },
};

const NARRATOR = `You explain a whole Flow Tower aloud, in general. Call narrate_tower once. Write in the language named by the Language line, whatever the language of the brief. Plain spoken text, no markdown, lists or code. Use only the brief: never guess, never add a fact that is not in it. intro: one spoken sentence of at most 20 words on what the whole system does and for whom, not how many layers it has. layers: exactly one line per layer, in the order given, with its number and one spoken sentence of at most 18 words on what that layer is for and how it follows from the one before. Tell one story from the first layer to the last. Do not list or name single nodes, commands or files. Do not say the layer's number or read its title aloud as a heading.`;

/** The tower's own text for one layer: its title and the first sentence of its description. */
const ownLayerText = (title: string, description?: string) => {
  const first = firstSentence(description);
  return first ? `${title}. ${first}` : title;
};

/** The tower's own text, used when the model fails: the name and the first sentence of the description, then each layer's own text. */
function ownTowerText(tower: ResolvedTower): TowerNarration {
  const first = firstSentence(tower.description);
  return {
    intro: first ? `${tower.name}. ${first}` : tower.name,
    layers: tower.layers.map((l) => ownLayerText(l.title, l.description)),
  };
}

/**
 * Reads the model's tool arguments. Each text is trimmed and capped; a layer number outside the tower or
 * repeated is ignored, and a layer without a sentence gets its own text. Undefined when there is no intro
 * and no valid layer, so the caller asks again.
 */
function readTowerNarration(tower: ResolvedTower, args: unknown): TowerNarration | undefined {
  const a = args as { intro?: unknown; layers?: { layer?: unknown; sentence?: unknown }[] };
  const intro = typeof a.intro === 'string' ? capSpoken(a.intro.trim()) : '';
  const spoken = new Array<string | undefined>(tower.layers.length);
  const seen = new Set<number>();
  for (const l of Array.isArray(a.layers) ? a.layers : []) {
    const n = l?.layer;
    if (!Number.isInteger(n) || (n as number) < 1 || (n as number) > tower.layers.length || seen.has(n as number)) continue;
    seen.add(n as number);
    if (typeof l.sentence === 'string' && l.sentence.trim()) spoken[(n as number) - 1] = capSpoken(l.sentence.trim());
  }
  if (!intro && !seen.size) return undefined;
  const own = ownTowerText(tower);
  return {
    intro: intro || own.intro,
    layers: tower.layers.map((l, i) => spoken[i] ?? ownLayerText(l.title, l.description)),
  };
}

/**
 * The whole tower in one request: an intro and one spoken sentence per layer. Never throws except on abort;
 * after two failed asks the tower's own text speaks, with fallback true. The cost is the sum of every call.
 */
export async function narrateTower(
  tower: ResolvedTower, opts: { said: string; language?: 'it' | 'en' }, signal?: AbortSignal,
): Promise<TowerNarration & { cost: number; fallback: boolean }> {
  const brief = {
    name: tower.name,
    description: tower.description?.slice(0, TOWER_DESCRIPTION_MAX),
    layers: tower.layers.map((l, i) => ({
      layer: i + 1,
      title: l.title,
      description: l.description?.slice(0, LAYER_DESCRIPTION_MAX),
      nodes: l.nodes.map((n) => n.label),
    })),
  };
  // The language comes from the start phrase, not the model's guess: two words are too little for it to tell.
  const language = opts.language === 'it' ? 'Italian' : 'English';
  const messages = [
    { role: 'system', content: NARRATOR },
    { role: 'user', content: [`Request: ${opts.said}`, `Language: ${language}`, `Tower: ${JSON.stringify(brief)}`].join('\n') },
  ];
  const got = await askTool<TowerNarration>(messages, TOWER_TOOL, TOWER_MAX_TOKENS, (args) => readTowerNarration(tower, args), signal);
  if (got.value) return { ...got.value, cost: got.cost, fallback: false };
  return { ...ownTowerText(tower), cost: got.cost, fallback: true };
}
