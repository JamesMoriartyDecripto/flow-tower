import type { Result } from './checks-rules.mjs';

export const RUNTIME_PREDICATES: Record<string, (repo: any, found: (repo: any, name: string) => any[]) => Result>;
