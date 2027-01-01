import type { NodeType } from '../../core/schema';
import type { ResolvedTower, Workspace } from '../../core/types';
import type { Space } from '../trace/store';
import { parseTrace, type TraceVoice } from './trace-commands';

/**
 * Voice commands, Italian and English, without an LLM: the transcript is matched against the
 * names of what is on screen (projects, layers, nodes). Matching is instant and runs offline.
 * Pure, so it is unit-tested (tests/voice-commands.test.ts).
 */
/** Where a `scroll` command goes: a page step, or an end of the file. */
export type ScrollTo = 'down' | 'up' | 'top' | 'bottom';
/** A `hub` command either shows one tab or closes the panel. */
export type HubTab = 'now' | 'machines' | 'close';

export type VoiceAction =
  | { kind: 'library' }
  | { kind: 'tower'; id: string }
  | { kind: 'layer'; index: number }
  | { kind: 'node'; tower: string; key: string }
  | { kind: 'view'; view: 'map' | 'tower' }
  | { kind: 'overview' }
  | { kind: 'back' }
  // "entra" / "enter the coder": the named node of the tower on screen, else the selected one.
  | { kind: 'enter'; node?: string }
  | { kind: 'close' }
  | { kind: 'close-file' }
  // "apri il suo file": the numbered one of the selected node's files (index 0-based).
  | { kind: 'its-file'; index: number; node?: string }
  // "il prossimo" / "file successivo": one step forward (dir 1) or back (dir -1), through the file
  // viewer, the last list shown, or the nodes of the focused layer (what 'auto').
  | { kind: 'step'; dir: 1 | -1; what: 'auto' | 'file' }
  // "scorri giù" / "scroll down": move the open file's viewer; the HUD listens for the event (#145b).
  | { kind: 'scroll'; to: ScrollTo }
  // "apri l'hub" / "show the machines": the Hub panel and its tab (#145b).
  | { kind: 'hub'; tab: HubTab }
  // "mostra solo gli agenti" / "show only agents": hide every other node type. No `only` shows them all.
  | { kind: 'types'; only?: NodeType[] }
  | { kind: 'mic-off' }
  // "fammi una panoramica guidata" / "stop the tour": the guided tour (#275). `said` is the transcript as given.
  // `lang` is set on start only: the language of the phrase that matched, so the narration is written in it.
  | { kind: 'tour'; op: 'start' | 'details' | 'stop'; said: string; lang?: 'it' | 'en'; layer?: number | 'here'; overview?: true }
  | { kind: 'ambiguous'; options: { label: string; action: VoiceAction }[] }
  | TraceVoice
  | { kind: 'unknown' };

/** `tower`: the one on screen (or behind the library); `library`: the library is open, so names mean projects first.
 * `space` is the workspace on screen; `traces`: a job is recorded or open, so Trace and Analysis phrases apply. */
export interface VoiceContext { ws: Workspace; tower?: ResolvedTower; library?: boolean; space?: Space; traces?: boolean }

/**
 * Kinds whose phrase regex is anchored to the whole utterance (`^…$`) belong here, and only those.
 * `enter` counts only when it names no node: a named one is a fuzzy match (see `isFixed`).
 * An anchored match means the user said exactly that command, not asked about it; kinds matched on a
 * keyword anywhere (`overview`, `view`, `mic-off`) would also fire on real questions like "what does
 * the overview show?", so they keep today's routing to the agent, as do the fuzzy name matches.
 */
export const FIXED_KINDS = new Set<VoiceAction['kind']>(['close-file', 'close', 'back', 'its-file', 'step', 'scroll', 'hub', 'types', 'tour', 'space', 'trace', 'enter']);

/** The parser matched a whole fixed phrase: a command, so it must not be sent to the agent. */
export const isFixed = (action: VoiceAction): boolean => FIXED_KINDS.has(action.kind) && !(action.kind === 'enter' && action.node !== undefined);

/** Lowercase, no accents, no punctuation: "Più Livelli!" → "piu livelli". A single letter joined by a hyphen is one word: "e-book" → "ebook". */
export const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\b([a-z])-(?=[a-z])/g, '$1').replace(/[^a-z0-9]+/g, ' ').trim();

const STOP = new Set(('il lo la i gli le l un una uno del dello della dei degli delle di da al allo alla ai agli alle a in su per con ' +
  'the a an of to on in at for and e ed please per favore mi ci fammi fai vedere puoi potresti vorrei ' +
  'me you can could would i like now just ok okay adesso ora').split(' '));
// Command words are not part of a name: "vai al nodo del triage" names "triage".
const VERBS = new Set(('apri aprire aprimi apriamo open mostra mostrami show vai andiamo passa passiamo spostati portami vediamo vedere ' +
  'entriamo torniamo voglio vorrei go goto take bring select seleziona livelli layers nodi nodes ' +
  'progetto project torre tower livello livelli layer level piano nodo node vista view voglio want see let s lets').split(' '));

const ORDINALS: Record<string, number> = {
  primo: 1, prima: 1, secondo: 2, seconda: 2, terzo: 3, terza: 3, quarto: 4, quarta: 4, quinto: 5, quinta: 5, sesto: 6, sesta: 6,
  settimo: 7, settima: 7, ottavo: 8, ottava: 8, nono: 9, nona: 9, decimo: 10, decima: 10, undicesimo: 11, dodicesimo: 12,
  uno: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12,
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

/** Every number word the parser knows, for the phrases that take one ("apri il file 2", "open the second file"). */
const NUM = Object.keys(ORDINALS).join('|');
const NUM_TOKEN = `(?:${NUM}|\\d{1,2})`;

/**
 * Spoken node-type names, Italian and English, mapped to `NODE_TYPES` (#145c). One table for the whole
 * feature: the parser reads what follows "mostra solo" / "show only" through it.
 */
const TYPE_WORDS: Record<string, NodeType> = {
  agente: 'agent', agenti: 'agent', agent: 'agent', agents: 'agent',
  strumento: 'tool', strumenti: 'tool', tool: 'tool', tools: 'tool',
  modello: 'model', modelli: 'model', model: 'model', models: 'model',
  decisione: 'decision', decisioni: 'decision', decision: 'decision', decisions: 'decision',
  umano: 'human', umani: 'human', human: 'human', humans: 'human',
  guardia: 'guard', guardie: 'guard', guard: 'guard', guards: 'guard',
  hook: 'hook', hooks: 'hook',
  ingresso: 'entry', ingressi: 'entry', entry: 'entry', entries: 'entry', input: 'entry', inputs: 'entry',
  uscita: 'output', uscite: 'output', output: 'output', outputs: 'output',
  memoria: 'memory', memorie: 'memory', memory: 'memory',
  processo: 'process', processi: 'process', process: 'process', processes: 'process',
};

/** The node types named by these words, in the order said; undefined when none of them names a type. */
function typeWords(words: string[]): NodeType[] | undefined {
  const only = words.map((w) => TYPE_WORDS[w]).filter((t): t is NodeType => t !== undefined);
  return only.length ? [...new Set(only)] : undefined;
}

/** One node type by the word used for it ("agenti", "tools", "le guardie"); undefined when unknown. */
export const nodeTypeOf = (name: string): NodeType | undefined => TYPE_WORDS[norm(name)];

const has = (words: string[], ...any: string[]) => any.some((w) => words.includes(w));
/** A command word, forgiving one wrong letter in longer words: Whisper hears "vista matta" for "vista mappa". */
const like = (words: string[], ...keys: string[]) =>
  keys.some((k) => words.some((w) => w === k || (k.length >= 5 && w.length >= 4 && distance(w, k) <= 1)));
const phrase = (text: string, re: RegExp) => re.test(text);

/** Edit distance, for misheard words ("triaje" → "triage"). */
function distance(a: string, b: string) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return d[b.length];
}

const close = (a: string, b: string) => a === b
  || (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a)))
  || (Math.min(a.length, b.length) >= 5 && distance(a, b) <= (Math.min(a.length, b.length) >= 8 ? 2 : 1));

/** How well the spoken words name a candidate: 0 (no) to 1 (every word, nothing else). */
export function score(words: string[], name: string) {
  const target = norm(name).split(' ').filter((w) => w && !STOP.has(w));
  if (!words.length || !target.length) return 0;
  // "devsquad" heard as one word still names "dev squad".
  const joined = target.join('');
  if (words.join('') === joined) return 1;
  const hit = words.filter((w) => target.some((t) => close(w, t))).length;
  const covered = target.filter((t) => words.some((w) => close(w, t))).length;
  return hit ? 0.7 * (hit / words.length) + 0.3 * (covered / target.length) : 0;
}

interface Candidate { label: string; names: string[]; action: VoiceAction }

/** Best candidate; several close ones are returned as a choice. */
function best(words: string[], candidates: Candidate[], min = 0.5, prefer?: (a: VoiceAction) => boolean): VoiceAction | undefined {
  const ranked = candidates
    .map((c) => ({ c, s: Math.max(...c.names.map((n) => score(words, n))) }))
    .filter((x) => x.s >= min)
    .sort((a, b) => b.s - a.s);
  if (!ranked.length) return undefined;
  const top = ranked.filter((x) => x.s >= ranked[0].s - 0.05);
  const kept = prefer ? top.filter((x) => prefer(x.c.action)) : [];
  const pick = kept.length ? kept : top;
  if (pick.length === 1) return pick[0].c.action;
  return { kind: 'ambiguous', options: pick.slice(0, 4).map((x) => ({ label: x.c.label, action: x.c.action })) };
}

const towerCandidates = (ws: Workspace, only?: string[]): Candidate[] => (only ?? Object.keys(ws.towers)).map((id) => ({
  label: ws.towers[id].name,
  names: [ws.towers[id].name, id.split('/').pop()!.replace(/\.tower\.yaml$/, '').replace(/[-_]/g, ' ')],
  action: { kind: 'tower', id },
}));

const layerCandidates = (t: ResolvedTower): Candidate[] => t.layers.map((l, index) => ({
  label: l.title, names: [l.title, l.id.replace(/[-_]/g, ' ')], action: { kind: 'layer', index },
}));

const nodeCandidates = (t: ResolvedTower): Candidate[] => t.layers.flatMap((l) => l.nodes.map((n) => ({
  label: `${n.label} (${l.title})`,
  names: [n.label, n.id.replace(/[-_]/g, ' '), ...(n.agent ? [n.agent.name, n.agent.id.replace(/[-_]/g, ' ')] : [])],
  action: { kind: 'node', tower: t.id, key: n.key } as VoiceAction,
})));

/** The layer number in "il terzo livello", "layer 3", "L03", or "the last layer". */
function layerNumber(words: string[], t: ResolvedTower): number | undefined {
  if (has(words, 'ultimo', 'ultima', 'last')) return t.layers.length - 1;
  for (const w of words) {
    const n = ORDINALS[w] ?? (/^l?0*(\d{1,2})$/.test(w) ? Number(w.replace(/^l/, '')) : undefined);
    if (n && n <= t.layers.length) return n - 1;
  }
}

/** Tower phrases that still mean something in Trace and Analysis: library, hub, mic-off, and an explicit project. */
const TRACE_SPACE_KEEPS = /^(apri|open) (il |the )?(progetto|project)\b/;

const SUB_TOWER = /\b(sotto ?torre|sub ?torre|sub ?tower|(?:torre|tower)(?= (?:di|of) (?:questo|this) (?:nodo|node)\b))\b/;
const NODE_WORD = /\b(nodo|node)\b/;
const ENTER_FILLER = new Set('nel nella nell sua suo its into questo questa this nodo node dentro'.split(' '));
const LEAD = new Set([...STOP, 'voglio', 'vorrei', 'want', 'let', 's', 'lets']);

function subTowerFirst(rest: string) {
  const sub = SUB_TOWER.exec(rest);
  const node = NODE_WORD.exec(rest);
  return sub && (!node || sub.index < node.index) ? sub : undefined;
}

const nameOf = (s: string) => s.split(' ').filter((w) => w && !STOP.has(w) && !ENTER_FILLER.has(w)).join(' ');

const OPENING_AS_SHOW = /^(?:fammi vedere|vediamo|let me see) /;
const MOVE_INTO = /^(?:vai|andiamo|scendi|portami|go down|go|step|take me|bring me) (?:dentro|all interno|inside|into)(?: (.*))?$/;
const SELECTED_NODE = /^(?:this one|questo nodo|this node)$/;

const OPEN = /^(?:apri|open|vai|go to|mostrami|show me|portami|take me)(?: (.*))?$/;

function afterLead(text: string): string {
  const words = text.replace(OPENING_AS_SHOW, 'mostrami ').split(' ');
  return words.slice(Math.max(words.findIndex((w) => !LEAD.has(w)), 0)).join(' ');
}

/** The node on screen whose whole name follows an open verb: "vai al sub tower" selects "Sub-tower", as on main. */
function openedNode(text: string, tower: ResolvedTower | undefined): VoiceAction | undefined {
  const open = OPEN.exec(afterLead(text));
  if (!open || !tower) return undefined;
  return best((open[1] ?? '').split(' ').filter((w) => w && !STOP.has(w)), nodeCandidates(tower), 1);
}

function enterRest(text: string, tower: ResolvedTower | undefined): string | undefined {
  const s = afterLead(text);
  const enter = /^(?:dentro|(?:entra|entriamo|entrare|enter|go into|go inside|dive in|dive into)(?: (.*))?)$/.exec(s);
  if (enter) return enter[1] ?? '';
  const move = MOVE_INTO.exec(s);
  if (move) {
    const rest = move[1] ?? '';
    return SELECTED_NODE.test(rest) ? '' : rest;
  }
  const open = OPEN.exec(s);
  const rest = open?.[1] ?? '';
  return open && subTowerFirst(rest) && !openedNode(text, tower) ? rest : undefined;
}

function asEnter(action: VoiceAction): VoiceAction {
  if (action.kind === 'node') return { kind: 'enter', node: action.key };
  if (action.kind === 'ambiguous') return { kind: 'ambiguous', options: action.options.map((o) => ({ label: o.label, action: asEnter(o.action) })) };
  return action;
}

function enterAction(rest: string, tower: ResolvedTower | undefined): VoiceAction | undefined {
  if (!rest) return { kind: 'enter' };
  const sub = subTowerFirst(rest);
  if (!sub && !NODE_WORD.test(rest)) return undefined;
  const name = sub ? nameOf(rest.slice(sub.index + sub[0].length)) || nameOf(rest.slice(0, sub.index)) : nameOf(rest);
  if (!name) return { kind: 'enter' };
  if (!tower) return { kind: 'unknown' };
  const withSub = new Set(tower.layers.flatMap((l) => l.nodes).filter((n) => n.tower).map((n) => n.key));
  const hit = best(name.split(' '), nodeCandidates(tower), 0.5, (a) => a.kind === 'node' && withSub.has(a.key));
  return hit ? asEnter(hit) : { kind: 'unknown' };
}

export function parseCommand(transcript: string, ctx: VoiceContext): VoiceAction {
  const text = norm(transcript);
  const { space } = ctx;
  if (ctx.traces) {
    const trace = parseTrace(text, space ?? 'tower');
    if (trace) return trace;
  }
  const parsed = parseTower(transcript, ctx);
  const action = enterRest(text, ctx.tower) === undefined ? parsed : asEnter(parsed);
  if (space !== 'trace' && space !== 'analysis') return action;
  const kept = action.kind === 'library' || action.kind === 'hub' || action.kind === 'mic-off'
    || (action.kind === 'tower' && TRACE_SPACE_KEEPS.test(text));
  return kept ? action : { kind: 'unknown' };
}

function parseTower(transcript: string, { ws, tower, library }: VoiceContext): VoiceAction {
  const text = norm(transcript);
  const all = text.split(' ').filter(Boolean);
  const words = all.filter((w) => !STOP.has(w) && !VERBS.has(w));

  if (phrase(text, /\b(spegni|disattiva|ferma|stop|turn off)\b.*\b(microfono|ascolto|voce|mic|microphone|listening)\b|^stop listening$/)) return { kind: 'mic-off' };
  const entry = enterRest(text, tower);
  const entered = entry === undefined ? undefined : enterAction(entry, tower);
  if (entered) return entered;
  const opened = openedNode(text, tower);
  if (opened) return opened;
  const saysNode = like(all, 'nodo', 'node', 'agente', 'agent');
  // A node named "Home" or "Map view" must stay reachable: the shortcuts below yield to an explicit node.
  // "progetti" stays exact: one letter from "progetto", which opens a project.
  if (!saysNode && (like(all, 'libreria', 'library') || has(all, 'home', 'progetti', 'projects')) && words.filter((w) => !ENTER_FILLER.has(w)).length <= 2) return { kind: 'library' };
  if (phrase(text, /^(indietro|torna indietro|back|go back|esci|su)$/)) return { kind: 'back' };
  // Scroll commands (#145b). Anchored whole-utterance, and after the `back` check: "su" alone stays
  // `back`, while "scorri su" / "su di poco" are scrolls. "giù" alone is the down page step.
  if (phrase(text, /^(scorri (in )?giu|giu|scroll down|page down)$/)) return { kind: 'scroll', to: 'down' };
  if (phrase(text, /^(scorri (in )?su|su di poco|scroll up|page up)$/)) return { kind: 'scroll', to: 'up' };
  if (phrase(text, /^(vai in fondo|fine del file|go to the bottom)$/)) return { kind: 'scroll', to: 'bottom' };
  if (phrase(text, /^(vai all inizio|inizio del file|go to the top)$/)) return { kind: 'scroll', to: 'top' };
  // Hub panel commands (#145b). norm drops the apostrophe, so "l'hub" arrives as "l hub".
  if (phrase(text, /^(mostra le macchine|le macchine|show the machines)$/)) return { kind: 'hub', tab: 'machines' };
  if (phrase(text, /^(chiudi l hub|close the hub)$/)) return { kind: 'hub', tab: 'close' };
  if (phrase(text, /^(apri l hub|pannello hub|hub|mostra l hub|open the hub|hub panel)$/)) return { kind: 'hub', tab: 'now' };
  // Node-type filter (#145c). Whole-utterance only: "mostra solo gli agenti" is a command, while
  // "cosa mostra solo per gli agenti?" stays a question for the agent. Everything after the "only"
  // keyword goes through one table of type words, so prepositions are simply not type names.
  if (phrase(text, /^(mostra (solo|soltanto)|show (me )?only) (.+)$/)) {
    const only = typeWords(all);
    if (only) return { kind: 'types', only };
  }
  // Reset: every type back on screen.
  if (phrase(text, /^(mostra (tutto|tutti( i nodi)?|ogni tipo)|tutti i nodi|show (everything|all( the nodes| nodes| types)?))$/)) return { kind: 'types' };
  // The guided tour (#275). Anchored, and before `overview`: "panoramica" and "tutta la torre" match that one anywhere,
  // so "panoramica guidata" and "spiegami la torre" must be read here first. "stop" alone is a tour stop; "stop
  // listening" was already caught as mic-off above.
  // Split by language, so the narration can be asked in the language the user spoke (the model cannot tell it from two words).
  if (phrase(text, /^(spiegami|raccontami) (la|questa|tutta la) torre nodo per nodo$/)) return { kind: 'tour', op: 'start', said: transcript, lang: 'it' };
  if (phrase(text, /^(explain|walk me through) (the|this|the whole) tower node by node$/)) return { kind: 'tour', op: 'start', said: transcript, lang: 'en' };
  if (phrase(text, /^(panoramica guidata|fammi (una|la) panoramica guidata|visita guidata|giro guidato|fammi il giro della torre|facciamo il giro della torre|spiegami (la|tutta la|questa) torre|raccontami la torre)$/)) return { kind: 'tour', op: 'start', said: transcript, lang: 'it', overview: true };
  if (phrase(text, /^(fammi una )?panoramica (della|di questa) torre( e dei livelli)?( e dei nodi)?$/)) return { kind: 'tour', op: 'start', said: transcript, lang: 'it', overview: true };
  if (phrase(text, /^(guided tour|start the guided tour|give me a guided tour|a tour of the tower|give me a tour of the tower|walk me through (the|this) tower|explain (the|this|the whole) tower)$/)) return { kind: 'tour', op: 'start', said: transcript, lang: 'en', overview: true };
  if (phrase(text, /^(dettagli|piu dettagli|nel dettaglio|in dettaglio|details|more details|in detail)$/)) return { kind: 'tour', op: 'details', said: transcript };
  if (phrase(text, /^(stop|basta|ferma|fermati|ferma il giro|fine del giro|stop the tour|end the tour)$/)) return { kind: 'tour', op: 'stop', said: transcript };
  if (phrase(text, /\b(panoramica|overview|insieme|tutta la torre|whole tower|tutti i livelli|all layers)\b/)) return { kind: 'overview' };
  if (!saysNode && like(all, 'mappa', 'map')) return { kind: 'view', view: 'map' };
  if (phrase(text, /\b(vista|view|modalita|mode) (torre|tower|3d)\b|\b(torre|tower) (view|3d)\b/)) return { kind: 'view', view: 'tower' };
  // Only two views exist: "vista <anything else>" is the map, however Whisper spelled it ("vista matta").
  if (phrase(text, /^(vista|view) \w+$|^\w+ view$/)) return { kind: 'view', view: 'map' };
  // Whole-utterance only: "chiudi il file del nodo X" names a node, so it stays with the agent.
  if (phrase(text, /^(chiudi (il |la )?(file|finestra|viewer|visualizzatore)|close (the )?(file|window|viewer))$/)) return { kind: 'close-file' };
  if (phrase(text, /^(chiudi|close|deseleziona|deselect|chiudi il pannello|close the panel)$/)) return { kind: 'close' };
  // Whole-utterance only: "apri il file del nodo triage" names a node, so it stays with the agent.
  // "indietro" alone is `back` (the whole-utterance check above); "indietro di uno" is a step here.
  const itsFile = new RegExp(
    '^(apri il suo file|il suo file' +
    `|apri (il )?(?:${NUM_TOKEN} )?file(?: ${NUM_TOKEN})?|il (?:${NUM_TOKEN} )?file` +
    `|open its file|its file|open (the )?(?:${NUM_TOKEN} )?file(?: ${NUM_TOKEN})?)$`,
  );
  if (phrase(text, itsFile)) {
    const n = words.map((w) => ORDINALS[w] ?? (/^\d{1,2}$/.test(w) ? Number(w) : undefined)).find((x) => x !== undefined);
    return { kind: 'its-file', index: (n ?? 1) - 1 };
  }
  const what = phrase(text, /^(file (successivo|precedente)|(prossimo|next) file|previous file)$/) ? 'file'
    : phrase(text, /^(il |the )?(prossimo|successivo|next|precedente|previous)( one)?$|^(e il prossimo|quello dopo|avanti|quello prima|indietro di uno)$/) ? 'auto'
      : undefined;
  if (what) return { kind: 'step', dir: has(words, 'precedente', 'previous', 'prima', 'indietro') ? -1 : 1, what };

  const saysTower = like(all, 'progetto', 'project', 'torre', 'tower', 'apri', 'open', 'aprimi');
  const saysLayer = like(all, 'livello', 'livelli', 'layer', 'level', 'piano');

  if (tower && saysLayer && !saysNode) {
    const n = layerNumber(words, tower);
    if (n !== undefined) return { kind: 'layer', index: n };
    return best(words, layerCandidates(tower)) ?? { kind: 'unknown' };
  }
  if (tower && saysNode) return best(words, nodeCandidates(tower)) ?? { kind: 'unknown' };
  if (saysTower) {
    const hit = best(words, towerCandidates(ws, ws.projects)) ?? best(words, towerCandidates(ws));
    if (hit) return hit;
  }
  // No keyword: whatever the words name best. In the library that is a project; in a tower, a layer or a node.
  if (!tower || library) {
    const hit = best(words, towerCandidates(ws));
    if (hit || !tower) return hit ?? { kind: 'unknown' };
  }
  return best(words, [...layerCandidates(tower), ...nodeCandidates(tower)])
    ?? best(words, towerCandidates(ws), 0.7)
    ?? { kind: 'unknown' };
}
