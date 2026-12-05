import type { SupervisorFact, RepoFacts } from './facts.d.mts';

export function parsePm2(relPath: string, text: string): SupervisorFact[];
export function parseSystemdUnit(relPath: string, text: string): SupervisorFact;
export function runtimeVersions(read: (p: string) => string | null, relPaths?: string[]): RepoFacts['runtime'];
export function deployFiles(relPaths: string[], read: (p: string) => string | null): RepoFacts['deploy'];
