import type { ResolvedNode, ResolvedTower, Workspace } from '../../core/types';
import { towerPath } from '../graph';
import { useHub } from '../hud/Hub';
import { runTraceAction, type TraceAction } from '../trace/keys';
import { chooseView } from '../settings';
import { findNode, useStore } from '../store';
import { useTrace, type Space } from '../trace/store';
import type { VoiceAction } from './commands';
import { runItsFile, runStep } from './referents';
import { isTouring, startTour, tourControl, type TourDeps } from './tour';
import type { TraceOp } from './trace-commands';

/** The event the viewer listens for; the agent tool dispatches the same one (#145b). */
export const SCROLL_EVENT = 'flow-tower:viewer-scroll';

/** The caption text for a transcript the parser could not turn into anything. */
export const NOT_UNDERSTOOD = 'Not understood';

/**
 * What execute needs from the module that owns the listening session. Passed in rather than imported:
 * voice.ts imports execute, so importing stop() back would close an import cycle.
 */
export interface ActionDeps {
  /** Turns the microphone off ("spegni il microfono"). */
  stop(): void;
  /** The guided tour's outside effects (speech, narration, caption), wired by voice.ts (#275). */
  tour: TourDeps;
}

const SPACE_NAME: Record<Space, string> = { tower: 'Tower', trace: 'Trace', analysis: 'Analysis' };

/** The actions that work on the job or the screen themselves, so they do not leave Trace or Analysis. */
const SPACE_KINDS = new Set<VoiceAction['kind']>(['space', 'trace', 'library', 'hub', 'mic-off', 'close-file', 'scroll', 'ambiguous', 'unknown']);

/** The keyboard action each voice op repeats; the ops that set playback or clear filters are handled apart. */
const KEY_OF_OP: Partial<Record<TraceOp, TraceAction>> = {
  next: 'nextEvent', previous: 'prevEvent', next_phase: 'nextPhase', previous_phase: 'prevPhase',
  next_problem: 'nextProblem', whole: 'whole', back: 'back',
};

/** What the trace shows now, in a few words: the event or phase open, else the whole job. */
function traceCaption(): string {
  const { event, phase } = useTrace.getState();
  if (event !== undefined) return 'Event open';
  return phase !== undefined ? `Phase ${phase + 1}` : 'Whole job';
}

function runTrace(op: TraceOp): string {
  const key = KEY_OF_OP[op];
  if (key) runTraceAction(key);
  else if (op === 'replay' || op === 'pause') useTrace.setState({ playing: op === 'replay' });
  else if (op === 'all_roles') useTrace.setState({ hidden: new Set() });
  else useTrace.setState({ hidden: new Set(), picked: new Set(), query: '' });
  return traceCaption();
}

/**
 * Selects a node of the tower on screen, then enters the sub-tower it holds: the store records the
 * selected node as the one the sub-tower was entered from. The library closes whatever the node holds.
 */
function enterFromNode(node: ResolvedNode, tower: ResolvedTower | undefined, ws: Workspace): string {
  const s = useStore.getState();
  if (s.library) s.showLibrary(false);
  s.select(node.key);
  if (!node.tower) {
    s.focusLayer(tower?.layers.findIndex((l) => l.nodes.includes(node)));
    return `${node.label} has no sub-tower`;
  }
  if (!ws.towers[node.tower]) return `The sub-tower of ${node.label} did not load`;
  s.enterTower(node.tower);
  return ws.towers[node.tower].name;
}

/** Applies an action with the same store calls as the keyboard; returns what it did, for the widget. */
export function execute(a: VoiceAction, { stop, tour }: ActionDeps): string {
  if (!SPACE_KINDS.has(a.kind) && useTrace.getState().space !== 'tower') void useTrace.getState().goTo('tower');
  const s = useStore.getState();
  const ws = s.workspace!;
  const tower = ws.towers[s.stack[s.stack.length - 1]];
  switch (a.kind) {
    case 'library': s.showLibrary(true); return 'Library';
    case 'tower': {
      const path = towerPath(ws, a.id);
      if (!path) return `${ws.towers[a.id].name} is not reachable from the library`;
      s.openPath(path);
      return ws.towers[a.id].name;
    }
    case 'layer': {
      const layer = tower?.layers[a.index];
      if (!layer) return NOT_UNDERSTOOD;
      if (s.library) s.showLibrary(false);
      s.select(undefined);
      s.focusLayer(a.index);
      return `L${String(a.index + 1).padStart(2, '0')} ${layer.title}`;
    }
    case 'node': {
      const t = ws.towers[a.tower];
      const layer = t?.layers.findIndex((l) => l.nodes.some((n) => n.key === a.key)) ?? -1;
      if (layer < 0) return NOT_UNDERSTOOD;
      if (s.library) s.showLibrary(false);
      if (a.tower !== tower?.id) {
        const path = towerPath(ws, a.tower);
        if (!path) return `${t.name} is not reachable from the library`;
        s.openPath(path, a.key);
      } else s.select(a.key);
      useStore.getState().focusLayer(layer);
      return `${findNode(t, a.key)?.label} · ${t.layers[layer].title}`;
    }
    case 'view': chooseView(a.view); return a.view === 'map' ? 'Map view' : 'Tower view';
    case 'overview':
      if (s.library) s.showLibrary(false);
      s.select(undefined);
      s.resetView();
      return 'Overview';
    case 'back':
      if (s.library && s.stack.length) s.showLibrary(false);
      else if (s.file) s.openFile(undefined);
      else if (s.selected) s.select(undefined);
      else if (s.focusedLayer !== undefined) s.resetView();
      else if (s.stack.length > 1) s.goTo(s.stack.length - 2);
      else s.showLibrary(true);
      return 'Back';
    case 'enter': {
      const key = a.node ?? s.selected;
      const node = findNode(tower, key);
      if (!node) return key ? NOT_UNDERSTOOD : 'Select a node, or name it';
      return enterFromNode(node, tower, ws);
    }
    case 'close': s.openFile(undefined); s.select(undefined); return 'Closed';
    // Closing the file keeps the selection: the node stays on screen behind the now empty viewer.
    case 'close-file':
      if (!s.file) return 'No file open';
      s.openFile(undefined);
      return 'File closed';
    case 'its-file': return runItsFile(a.index, a.node);
    case 'step': return runStep(a.dir, a.what);
    case 'scroll':
      // No file open: the viewer's own listener never mounts, so the action answers here.
      if (!s.file) return 'No file open';
      window.dispatchEvent(new CustomEvent(SCROLL_EVENT, { detail: a.to }));
      return a.to === 'down' ? 'Scrolled down' : a.to === 'up' ? 'Scrolled up' : a.to === 'top' ? 'Top of the file' : 'End of the file';
    case 'hub': {
      const hub = useHub.getState();
      if (a.tab === 'close') { hub.close(); return 'Hub closed'; }
      // Opening is a read of the hub's own view; on a non-hub page there is nothing to show.
      if (hub.me?.hub === false) return 'Not a hub';
      hub.show(a.tab);
      return a.tab === 'machines' ? 'Hub · Machines' : 'Hub';
    }
    case 'types':
      s.showOnlyTypes(a.only);
      return a.only?.length ? `Showing ${a.only.join(', ')}` : 'Showing every type';
    case 'mic-off': setTimeout(stop); return 'Microphone off';
    case 'tour':
      if (a.op === 'start') return startTour(a.said, tour, a.lang, a.layer, a.overview) ?? NOT_UNDERSTOOD;
      // "dettagli" and "stop" with no tour are plain words: they go on to the agent, as they did before #275.
      if (!isTouring()) return NOT_UNDERSTOOD;
      return tourControl(a.op);
    case 'space':
      if (s.library) s.showLibrary(false);
      void useTrace.getState().goTo(a.space);
      return SPACE_NAME[a.space];
    case 'trace':
      if (a.op === 'phase') {
        useTrace.getState().showPhase(a.index, false);
        return traceCaption();
      }
      if (a.op === 'only_role') {
        useTrace.getState().toggleTrack(a.role, true);
        return traceCaption();
      }
      return runTrace(a.op);
    case 'ambiguous': return `Which one? ${a.options.map((o, i) => `${i + 1}. ${o.label}`).join('  ')}`;
    case 'unknown': return NOT_UNDERSTOOD;
  }
}
