import type { Context, Facts, RepoFacts } from './facts.d.mts';

export function parseContext(md: string | null): Context;
export function inventoryRepo(dir: string): RepoFacts;
export function inventory(dirs: string[], context: Context): Facts;
