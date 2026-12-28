import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const traceDir = 'src/app/trace';
const boardDir = 'src/app/trace/board';
const declaration = /^(?:export\s+)?(?:function\s+(\w+)|const\s+(\w+)\s*=\s*(?:\(|\w+\s*=>))/;
const longest = 100;
const exempt = 'TimeChart';

interface TopFunction {
  name: string;
  block: string;
  lines: number;
}

function topLevelFunctions(text: string): TopFunction[] {
  const lines = text.split('\n');
  return lines.flatMap((line, start) => {
    const found = declaration.exec(line);
    if (!found) return [];
    const name = found[1] ?? found[2];
    const close = lines.findIndex((l, j) => j > start && /^\};?$/.test(l));
    const end = line.trimEnd().endsWith(';') ? start : close < 0 ? lines.length - 1 : close;
    const block = lines.slice(start, end + 1).join('\n');
    return [{ name, block, lines: end - start + 1 }];
  });
}

/** The header is dropped and `=>` is read as `function`, so the same code in either spelling compares equal. */
function shape(block: string): string {
  const body = block.slice(block.indexOf('('));
  return body.replace(/\s+/g, '').replace(')=>', ')').replace(/;$/, '');
}

function duplicateFunctions(files: Record<string, string>): string[] {
  const homes = new Map<string, string[]>();
  for (const [file, text] of Object.entries(files)) {
    for (const fn of topLevelFunctions(text)) {
      const key = shape(fn.block);
      homes.set(key, [...(homes.get(key) ?? []), `${file}:${fn.name}`]);
    }
  }
  return [...homes.values()].filter((names) => names.length > 1).map((names) => names.join(', '));
}

function longFunctions(files: Record<string, string>): string[] {
  return Object.entries(files).flatMap(([file, text]) =>
    topLevelFunctions(text)
      .filter((fn) => fn.lines > longest && fn.name !== exempt)
      .map((fn) => `${file}:${fn.name} (${fn.lines} lines)`),
  );
}

function sourcesIn(dir: string): Record<string, string> {
  const files = readdirSync(join(root, dir)).filter((f) => /\.tsx?$/.test(f));
  return Object.fromEntries(files.map((f) => [join(dir, f), readFileSync(join(root, dir, f), 'utf8')]));
}

describe('each trace helper has one home (#551)', () => {
  it('names the two files and the function when one body is written in two files', () => {
    const files = {
      'a.ts': 'export function pct(share: number) {\n  return `${share * 100}%`;\n}\n',
      'b.tsx': 'const pct = (share: number) => {\n  return `${share * 100}%`;\n};\n',
    };
    expect(duplicateFunctions(files)).toEqual(['a.ts:pct, b.tsx:pct']);
  });

  it('accepts two functions whose bodies differ', () => {
    const files = {
      'a.ts': 'export function pct(share: number) {\n  return `${share * 100}%`;\n}\n',
      'b.tsx': 'const pct = (share: number) => {\n  return `${share * 10}%`;\n};\n',
    };
    expect(duplicateFunctions(files)).toEqual([]);
  });

  it('names a function over 100 lines under board/, and passes one of exactly 100 lines or the exempt TimeChart', () => {
    const body = (n: number) => ['function f(x: number) {', ...Array(n - 2).fill('  x += 1;'), '}'].join('\n');
    expect(longFunctions({ 'board/Long.tsx': body(101) })).toEqual(['board/Long.tsx:f (101 lines)']);
    expect(longFunctions({ 'board/Edge.tsx': body(100) })).toEqual([]);
    const timeChart = body(120).replace('function f', 'function TimeChart');
    expect(longFunctions({ 'board/TimeChart.tsx': timeChart })).toEqual([]);
  });

  it('reads a component whose props span several lines to its closing brace, so same props with other bodies pass', () => {
    const component = (name: string, body: string) =>
      [`export function ${name}({`, '  rows,', '  title,', '}: Props) {', `  return ${body};`, '}'].join('\n');
    const files = { 'a.tsx': component('ContextChart', '1'), 'b.tsx': component('SpeedChart', '2') };
    expect(duplicateFunctions(files)).toEqual([]);
  });

  it('names a multi-line-props component over 100 lines, and passes one of exactly 100 lines', () => {
    const body = (n: number) =>
      [`export function Wide({`, '  rows,', '  title,', '}: Props) {', ...Array(n - 5).fill('  rows.push(1);'), '}'].join('\n');
    expect(longFunctions({ 'board/Wide.tsx': body(101) })).toEqual(['board/Wide.tsx:Wide (101 lines)']);
    expect(longFunctions({ 'board/Wide.tsx': body(100) })).toEqual([]);
  });

  it('keeps one copy of each helper across the trace folder and its board', () => {
    expect(duplicateFunctions({ ...sourcesIn(traceDir), ...sourcesIn(boardDir) })).toEqual([]);
  });

  it('keeps every board function under 100 lines, except TimeChart', () => {
    expect(longFunctions(sourcesIn(boardDir))).toEqual([]);
  });
});
