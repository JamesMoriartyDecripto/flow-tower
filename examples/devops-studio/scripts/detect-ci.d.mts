import type { CiFact } from './facts.d.mts';

export function redactCommand(text: string): string;
export function parseGithubWorkflow(relPath: string, text: string): CiFact;
export function parseGitlabCi(relPath: string, text: string): CiFact;
