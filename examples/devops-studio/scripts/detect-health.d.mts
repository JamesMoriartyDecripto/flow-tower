import type { HealthFact, PlatformCheck } from './facts.d.mts';

export function detectHealth(
  relPaths: string[],
  read: (p: string) => string | null,
): { health: HealthFact[]; platformChecks: PlatformCheck[] };
