import { useFrames } from './frames';
import { axisOf } from './selectors';
import { useTrace, type Space } from './store';
import { eventsOf } from './view';

const SPACE_BY_CODE = new Map<string, Space>([
  ['Digit1', 'tower'],
  ['Digit2', 'trace'],
  ['Digit3', 'analysis'],
]);

/** The workspace for Shift+1, Shift+2 or Shift+3 (read from the physical key, so any layout works). */
export function spaceKey(event: Pick<KeyboardEvent, 'code' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>): Space | undefined {
  if (!event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return undefined;
  return SPACE_BY_CODE.get(event.code);
}

export type TraceAction =
  | 'prevEvent' | 'nextEvent' | 'prevPhase' | 'nextPhase' | 'replay' | 'whole'
  | 'nextProblem' | 'rangeStart' | 'rangeEnd' | 'phaseOnly' | 'search' | 'back' | 'shrink';

const ACTION_BY_KEY = new Map<string, TraceAction>([
  ['z', 'shrink'],
  ['ArrowLeft', 'prevEvent'],
  ['ArrowRight', 'nextEvent'],
  ['ArrowUp', 'prevPhase'],
  ['ArrowDown', 'nextPhase'],
  [' ', 'replay'],
  ['Home', 'whole'],
  ['n', 'nextProblem'],
  ['i', 'rangeStart'],
  ['o', 'rangeEnd'],
  ['f', 'phaseOnly'],
  ['/', 'search'],
  ['Escape', 'back'],
]);

/** The trace and analysis action for a key press. Ctrl, Alt and Meta belong to the browser; letters match in any case. */
export function traceKey(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>): TraceAction | undefined {
  if (event.ctrlKey || event.metaKey || event.altKey) return undefined;
  return ACTION_BY_KEY.get(event.key.length === 1 ? event.key.toLowerCase() : event.key);
}

/** Runs a trace action on the open job; Esc steps back one level: event, phase, then filters. */
export function runTraceAction(action: TraceAction): void {
  const { job, phase, event, call, range, playing, head, from, hidden, picked, query, alone } = useTrace.getState();
  const open = job && eventsOf(job).find((e) => e.id === event);
  const { step, showPhase, nextProblem, setRange, showWhole, goTo } = useTrace.getState();
  switch (action) {
    case 'prevEvent': return step(-1);
    case 'nextEvent': return step(1);
    case 'prevPhase':
      if (phase === undefined) return;
      if (phase === 0) return showWhole();
      return showPhase(phase - 1, false);
    case 'nextPhase': return showPhase((phase ?? -1) + 1, false);
    case 'replay': return useTrace.setState({ playing: !playing });
    case 'whole': return showWhole();
    case 'shrink': return useFrames.getState().toggleBoth();
    case 'nextProblem': return nextProblem();
    case 'rangeStart':
      if (job && open) setRange([axisOf(job).x(open.start), range[1]]);
      return;
    case 'rangeEnd':
      if (job && open) setRange([range[0], axisOf(job).x(open.end)]);
      return;
    case 'phaseOnly': {
      const index = job?.phases.findIndex((p) => p.events.some((e) => e.id === event)) ?? -1;
      if (index < 0) return;
      showPhase(index, false);
      return useTrace.setState({ event });
    }
    case 'search':
      document.querySelector<HTMLInputElement>('input[aria-label="Search events"]')?.focus();
      return;
    case 'back':
      if (call !== undefined) return useTrace.setState({ call: undefined });
      if (event !== undefined) return useTrace.setState({ event: undefined, pinned: undefined, from: undefined, playing: false, head: undefined });
      if (phase !== undefined) return useTrace.setState({ phase: undefined, range: [0, 1], settled: [0, 1], pinned: undefined, from: undefined, playing: false, head: undefined });
      if (hidden.size || picked.size || query) return useTrace.setState({ hidden: new Set(), picked: new Set(), query: '', pinned: undefined, from: undefined, playing: false, head: undefined });
      if (playing || head !== undefined || from !== undefined) return useTrace.setState({ playing: false, head: undefined, from: undefined });
      if (alone) void goTo('tower');
  }
}
