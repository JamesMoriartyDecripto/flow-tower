import type { Loc } from './facts.d.mts';

export function podSecurity(relPaths: string[], read: (p: string) => string | null): Loc[];
export function shellEntrypoints(
  dockerfiles: { path: string }[],
  read: (p: string) => string | null,
): { path: string; line: number; script: string | null; exec: boolean | null; migrates?: boolean }[];
export function isDevDockerfile(path: string): boolean;
