import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEMES } from '../src/app/themes';

function channel(hex: string, at: number): number {
  const v = parseInt(hex.slice(at, at + 2), 16) / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('link colour', () => {
  it('gives every theme a live run colour readable on its background (4.5:1)', () => {
    for (const t of THEMES) {
      expect(contrast(t.live.run, t.bg), t.name).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('colours links with the live run colour unless a rule sets its own', () => {
    const css = readFileSync(new URL('../src/app/styles.css', import.meta.url), 'utf8');
    expect(css).toMatch(/:where\(a\)\s*\{[^}]*color:\s*var\(--live-run\)/);
  });
});
