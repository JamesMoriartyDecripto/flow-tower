import type { CiFact } from './facts.d.mts';

export function parseOtherCi(relPath: string, text: string, read?: (path: string) => string | null): CiFact | null;
