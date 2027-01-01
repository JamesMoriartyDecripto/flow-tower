import { existsSync, readdirSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { readPiLog } from '../core/pi-log.ts';
import type { Subagent } from '../core/session-job.ts';
import { parseLines, timeOf, type Raw } from '../core/session-log.ts';
import { str } from '../core/trace-run.ts';

interface PiFile {
  path: string;
  text: string;
  lines: Raw[];
}

/** The subagents of a Pi session: each session below the folder named after `file`, with its parent among the files read. */
export function piSubagents(file: string, readText: (path: string) => string): Subagent[] {
  const folder = join(dirname(file), basename(file, '.jsonl'));
  const files = [file, ...jsonlBelow(folder)].map((path): PiFile => {
    const text = readText(path);
    return { path, text, lines: parseLines(text) };
  });
  const [main, ...below] = files;
  return below.flatMap((subagent) => {
    const first = subagent.lines.at(0);
    const parentPath = str(first?.parentSession);
    const at = first === undefined ? undefined : timeOf(first);
    if (first?.type !== 'session' || parentPath === undefined) return [];
    const parent = parentFile(files, parentPath);
    const known = new Set((parent?.lines ?? []).flatMap((line) => str(line.id) ?? []));
    const log = readPiLog(subagent.text, known);
    return [{ id: str(first.id) ?? '', type: 'subagent', description: log.title, parent: parentOf(parent, main, at), log }];
  });
}

function jsonlBelow(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { encoding: 'utf8', recursive: true })
    .filter((name) => name.endsWith('.jsonl'))
    .map((name) => join(folder, name))
    .sort();
}

function parentFile(files: PiFile[], parentPath: string): PiFile | undefined {
  const exact = files.find((f) => resolve(f.path) === resolve(parentPath));
  if (exact !== undefined) return exact;
  const named = files.filter((f) => basename(f.path) === basename(parentPath) && basename(dirname(f.path)) === basename(dirname(parentPath)));
  return named.length === 1 ? named[0] : undefined;
}

function parentOf(parent: PiFile | undefined, main: PiFile, at: number | undefined): Subagent['parent'] {
  if (parent === undefined || at === undefined) return undefined;
  return { id: parent === main ? 'main' : (str(parent.lines.at(0)?.id) ?? ''), at };
}
