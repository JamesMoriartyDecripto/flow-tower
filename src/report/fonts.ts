/*
 * The brand faces the report prints with, embedded as data URLs, so the PDF carries them on every machine
 * and does not fall back to the system's sans or mono. Node only: the files are read from node_modules.
 */

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const resolveFile = createRequire(import.meta.url).resolve;

const FACES: readonly { family: string; weight: number; file: string }[] = [
  { family: 'Rajdhani', weight: 500, file: '@fontsource/rajdhani/files/rajdhani-latin-500-normal.woff2' },
  { family: 'Rajdhani', weight: 600, file: '@fontsource/rajdhani/files/rajdhani-latin-600-normal.woff2' },
  { family: 'Rajdhani', weight: 700, file: '@fontsource/rajdhani/files/rajdhani-latin-700-normal.woff2' },
  { family: 'JetBrains Mono', weight: 400, file: '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2' },
  { family: 'JetBrains Mono', weight: 700, file: '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2' },
  { family: 'Orbitron', weight: 800, file: '@fontsource/orbitron/files/orbitron-latin-800-normal.woff2' },
];

let cached: string | undefined;

/** The `@font-face` rules for the report's brand faces, as one CSS string. Computed once per process. */
export function fontFacesCss(): string {
  cached ??= FACES.map(({ family, weight, file }) => {
    const base64 = readFileSync(resolveFile(file)).toString('base64');
    return (
      `@font-face{font-family:"${family}";font-style:normal;font-weight:${weight};font-display:block;` +
      `src:url(data:font/woff2;base64,${base64}) format("woff2")}`
    );
  }).join('\n');
  return cached;
}
