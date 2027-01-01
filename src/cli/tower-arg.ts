import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { exit } from 'node:process';
import { towerMatches } from '../../bin/tower-resolver.js';
import { loadLibrary } from '../core/loader.ts';
import type { ResolvedTower } from '../core/types.ts';

export const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function fail(message: string): never {
  console.error(message);
  exit(1);
}

export function towerOf(arg: string): string {
  const matches = towerMatches(arg);
  if (matches.length === 1) return matches[0];
  if (matches.length === 0) fail(`no tower at or named "${arg}": pass a path, or a name from flow-tower library list`);
  fail(`"${arg}" matches several towers: ${matches.join(', ')}: pass a path`);
}

function towerFileIn(folder: string): string {
  const names = readdirSync(folder).filter((name) => name.endsWith('.tower.yaml')).sort();
  if (names.length === 0) fail(`${folder}: no tower file in this folder`);
  if (names.length > 1) fail(`${folder} holds several towers: ${names.join(', ')}: pass one of them`);
  return join(folder, names[0]);
}

export async function towerIn(path: string): Promise<{ file: string; tower: ResolvedTower }> {
  let isDirectory: boolean;
  try {
    isDirectory = statSync(path).isDirectory();
  } catch (e) {
    fail(`${path}: ${messageOf(e)}`);
  }
  const file = isDirectory ? towerFileIn(path) : path;
  const { workspace, files } = await loadLibrary([file]);
  const id = [...files].find(([, p]) => p === file)?.[0];
  const tower = id === undefined ? undefined : workspace.towers[id];
  if (!tower) fail(`${file} is not a tower file`);
  const broken = tower.issues.find((i) => i.level === 'error');
  if (broken) fail(`${file}: ${broken.message}; run flow-tower validate`);
  return { file, tower };
}
