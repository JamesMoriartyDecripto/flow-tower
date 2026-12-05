import type { Facts } from './facts.mjs';

export interface GroundedResult {
  ok: boolean;
  citations: string[];
  missing: { cite: string; reason: string }[];
  uncited: string[];
  proposed: string[];
}

/** Checks every citation (repo paths, lines, DOPnn ids) of a report against the facts. */
export function checkGrounded(reportText: string, facts: Pick<Facts, 'repos'> | { repos: { name: string; root: string; commit: string | null }[] }, scorecard?: unknown, drafts?: string): GroundedResult;
