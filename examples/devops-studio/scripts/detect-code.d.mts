import type { Loc, HealthFact, MongoFact } from './facts.d.mts';

/** Matches a status line or call that reports a 5xx response (used by detect-health.mjs). */
export const FAIL_STATUS: RegExp;

export interface SourceScan {
  uris: MongoFact['uris'];
  indexes: Loc[];
  transactions: Loc[];
  writeConcern: Loc[];
  health: HealthFact[];
  hardcoded: { path: string; line: number; kind: 'mongo-uri' | 'host' }[];
  hosts: string[];
  envReads: { name: string; path: string; line: number }[];
  bootCheck: Loc[];
  requestId: Loc[];
  redaction: Loc[];
  rateLimits: (Loc & { gated?: boolean; definition?: boolean })[];
  credentialLookups: Loc[];
  shutdown: Loc[];
  mcpDefaultScopes: { path: string; line: number; write: boolean }[];
  mcpTransportAuth: Loc[];
  mcpAudit: Loc[];
}

export function healthTraits(text: string): { failStatus: boolean; revision: boolean };
export function scanSource(relPath: string, text: string, opts: { isTest: boolean }): SourceScan;
