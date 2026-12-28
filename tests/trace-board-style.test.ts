import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const boardDir = fileURLToPath(new URL('../src/app/trace/board/', import.meta.url));
const hexColour = /#[0-9a-fA-F]{3,8}\b/;

function hexColoursIn(name: string, text: string): string[] {
  return text
    .split('\n')
    .flatMap((line, i) => (hexColour.test(line) ? [`${name}:${i + 1}`] : []));
}

describe('trace board drawings use the app theme (551-15j)', () => {
  it('no board file writes a colour as a hex literal, except the EDIT_BLUE constant', () => {
    const files = readdirSync(boardDir).filter((f) => /\.tsx?$/.test(f));
    const hits = files.flatMap((f) => {
      const lines = readFileSync(join(boardDir, f), 'utf8').split('\n');
      return hexColoursIn(f, lines.filter((line) => !line.includes('EDIT_BLUE =')).join('\n'));
    });
    expect(hits).toEqual([]);
  });

  it('the matcher finds a hex colour in a drawing and ignores a theme variable', () => {
    expect(hexColoursIn('sample.tsx', "<rect fill=\"#07162e\" />\n<rect fill=\"var(--bg)\" />")).toEqual([
      'sample.tsx:1',
    ]);
  });
});
