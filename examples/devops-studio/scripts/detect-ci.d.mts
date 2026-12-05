import type { CiFact } from './facts.d.mts';

export const RUN_KINDS: { kind: string; re: RegExp }[];
type Read = (path: string) => string | null;
export function makeRun(read?: Read): (text: string, line: number) => { line: number; kinds: string[] };
export function parseGithubWorkflow(relPath: string, text: string, read?: Read): CiFact;
export function parseGitlabCi(relPath: string, text: string, read?: Read): CiFact;
