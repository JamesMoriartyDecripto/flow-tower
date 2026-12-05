import type { Evidence, Status } from './checks-rules.mjs';

export interface ChecklistRow {
  id: string;
  title: string;
  level: string;
  tier: number;
  decidedBy: 'code' | 'hint' | 'expert';
  appliesTo: string[];
  owner: string;
  source: string;
  area: string;
}

export interface CheckResult {
  id: string;
  title: string;
  area: string;
  level: string;
  tier: number;
  note?: string;
  owner: string;
  decidedBy: string;
  status: Status;
  lean?: 'pass' | 'fail';
  perRepo: Record<string, Status>;
  leanPerRepo: Record<string, 'pass' | 'fail'>;
  evidence: (Evidence & { repo: string })[];
}

export interface Scorecard {
  version: 2;
  generated: string;
  context: any;
  commits: Record<string, string | null>;
  checks: CheckResult[];
  summary: { pass: number; fail: number; open: number; na: number; unavailable: number; checksNotRun: number; later: number; scanners: Record<string, { ran: number; notRun: { repo: string; reason?: string }[] }> };
}

export function parseChecklist(md: string): ChecklistRow[];
export function score(facts: any, checks: ChecklistRow[]): Scorecard;
