import type { Verdict } from './decide';
import { applyAliases, notesForAgent } from './journal';
import { isHallucination, stripNoise } from './noise';
import { askDecision, parseNow, routeOf, type PendingOptions } from './route';
import { screenNow } from './toolset';
import { openTurn } from './turn';

/** A decision and the first chat step, asked while the phrase is still being spoken (#553). */
export interface Ahead {
  text: string;
  screen: string;
  verdict?: Promise<Verdict>;
  opening?: Promise<Response>;
  abort: AbortController;
}

/** Lets a promise that nobody awaits fail quietly: a refused or dropped opening is asked again, or not needed. */
export function unawaited(p: Promise<unknown> | undefined) {
  p?.catch(() => undefined);
}

/** Asks the decision and opens the agent turn for a phrase now, whatever the parser made of it. */
export function askBoth(text: string, { agent, decideAt }: { agent?: boolean; decideAt?: number }): Ahead {
  const abort = new AbortController();
  const verdict = decideAt !== undefined ? askDecision(text, decideAt, abort.signal) : undefined;
  const opening = agent ? openTurn(text, notesForAgent(), abort.signal) : undefined;
  unawaited(opening);
  return { text, screen: screenNow(), verdict, opening, abort };
}

/**
 * Starts the decision and the first agent step for an early copy of a phrase. Undefined when the copy is
 * noise, a pick, or something the parser understands: those are not asked about.
 */
export function prepareAhead(
  heard: string,
  { agent, options, decideAt }: { agent?: boolean; options?: PendingOptions; decideAt?: number },
): Ahead | undefined {
  const stripped = stripNoise(heard);
  if (isHallucination(stripped)) return undefined;
  const text = applyAliases(stripped);
  const route = routeOf(text, { agent, options });
  const action = parseNow(text, options);
  if (route === 'pick' || (route === 'parser' && action !== undefined && action.kind !== 'unknown')) return undefined;
  return askBoth(text, { agent, decideAt });
}

/** True when the prepared text and the screen are still the ones it was asked about. */
export const stillRight = (ahead: Ahead, text: string) => ahead.text === text && ahead.screen === screenNow();
