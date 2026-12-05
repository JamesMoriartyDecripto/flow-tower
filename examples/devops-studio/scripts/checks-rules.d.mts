export interface Evidence { path?: string; line?: number; note: string }
export type Status = 'pass' | 'fail' | 'open' | 'n/a' | 'unavailable' | 'not-run';
export interface Result { status: Status; evidence: Evidence[] }

export const PREDICATES: Record<string, (repo: any, context: any, repoCount?: number, repos?: any[]) => Result>;
