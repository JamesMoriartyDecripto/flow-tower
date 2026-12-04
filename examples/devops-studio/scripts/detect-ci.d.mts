import type { CiFact } from './facts.d.mts';

export const RUN_KINDS: { kind: string; re: RegExp }[];
export function parseGithubWorkflow(relPath: string, text: string): CiFact;
export function parseGitlabCi(relPath: string, text: string): CiFact;
