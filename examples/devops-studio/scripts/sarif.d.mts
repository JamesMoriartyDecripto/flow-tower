export interface SarifFinding { path: string; line: number; rule: string; level: string }

/** Findings of a SARIF document with paths relative to root; never message text. */
export function parseSarif(json: any, root: string): SarifFinding[];
