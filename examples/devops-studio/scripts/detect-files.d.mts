import type { DockerfileFact, IacFact, Loc, ManifestFact } from './facts.d.mts';

export type Read = (p: string) => string | null;

export function manifests(relPaths: string[], read: Read): ManifestFact[];
export function dockerfiles(relPaths: string[], read: Read): DockerfileFact[];
export function iac(relPaths: string[], read: Read): IacFact[];
export function envFiles(relPaths: string[], gitignoreText: string): { path: string; ignored: boolean; example: boolean }[];
export function updateBots(relPaths: string[], read: Read): { active: string[]; disabled: string[] };
export function openapi(relPaths: string[], read: Read): (string | { path: string; line: number; generated: true })[];
export function loadTests(relPaths: string[], read: Read): string[];
export function testSuites(relPaths: string[], read: Read): { command: string; path: string }[];
export function migrationsInfo(
  relPaths: string[],
  gitignoreText: string,
  read: Read,
): { tool: string | null; folder: string | null; ignored: boolean; record: Loc | null };
export function loggingLibs(relPaths: string[], read: Read): string[];
export function withImplied(roles: string[]): string[];
export function guessRoles(facts: {
  relPaths: string[];
  read: Read;
  manifests: ManifestFact[];
  iac: IacFact[];
}): string[];
