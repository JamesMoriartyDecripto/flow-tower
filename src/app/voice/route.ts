import { useStore } from '../store';
import { useTrace } from '../trace/store';
import { isFixed, parseCommand, type VoiceAction } from './commands';
import { decide, decideTrace, type Verdict } from './decide';
import { pickOf } from './pick';
import { wantsAgent } from './agent';
import { workspace } from './toolset';

/** The choices a command offered: "il primo" / "the second" picks one of them. */
export type PendingOptions = { label: string; action: VoiceAction }[];

/** Where a phrase goes: a pick of the pending choice, the parser, or the agent. */
export type Route = 'pick' | 'parser' | 'agent';

/**
 * The parser action for a transcript, from the store as it is now: a pending choice answers it, otherwise
 * the command parser reads it. Undefined when no workspace is loaded: there is nothing to act on.
 */
export function parseNow(text: string, options: PendingOptions | undefined): VoiceAction | undefined {
  const s = useStore.getState();
  const ws = s.workspace;
  if (!ws) return undefined;
  const pick = options && pickOf(text);
  if (pick !== undefined && options![pick]) return options![pick].action;
  const trace = useTrace.getState();
  const traces = trace.job !== undefined || trace.opened.length > 0 || trace.jobs.length > 0;
  return parseCommand(text, { ws, tower: ws.towers[s.stack[s.stack.length - 1]], library: s.library, space: workspace(), traces });
}

/**
 * Where a phrase goes. A numbered choice is waiting: "il primo" answers it. A whole fixed phrase the parser
 * knows ("chiudi il file") stays on the instant, free parser route even with an agent configured (#128).
 * Questions and requests the parser does not own go to the agent.
 */
export function routeOf(text: string, { agent, options }: { agent?: boolean; options?: PendingOptions }): Route {
  if (options && pickOf(text) !== undefined) return 'pick';
  const fixed = isFixed(parseNow(text, options) ?? { kind: 'unknown' });
  return !agent || fixed || !wantsAgent(text) ? 'parser' : 'agent';
}

/**
 * The decision model (#518) on what is on screen: the open trace job, else the tower in view. Undefined when
 * there is nothing to ask about.
 */
export function askDecision(text: string, decideAt: number, signal?: AbortSignal): Promise<Verdict> | undefined {
  const s = useStore.getState();
  const inTower = workspace() === 'tower';
  const tower = s.library ? undefined : s.stack[s.stack.length - 1];
  const onScreen = inTower && tower ? s.workspace?.towers[tower] : undefined;
  const job = inTower ? undefined : useTrace.getState().job;
  if (job) return decideTrace(text, job, decideAt, signal);
  if (onScreen) return decide(text, onScreen, decideAt, signal);
  return undefined;
}
