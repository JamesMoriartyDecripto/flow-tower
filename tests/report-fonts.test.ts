import { describe, expect, it } from 'vitest';
import { fontFacesCss } from '../src/report/fonts.ts';
import { renderReport } from '../src/report/html.ts';
import { REPORT_CSS } from '../src/report/report.css.ts';
import type { ReportDoc } from '../src/report/model.ts';

const doc: ReportDoc = {
  type: 'validation',
  typeTitle: 'Validation review',
  title: 'Tower review',
  classification: 'internal',
  sources: [],
  sections: [{ id: 'summary', title: 'Summary', blocks: [{ kind: 'text', text: 'Ok.', origin: 'data' }] }],
};

const FACE_RE = /@font-face\{font-family:"([^"]+)";font-style:normal;font-weight:(\d+);[^}]*data:font\/woff2;base64,/g;

describe('report fonts', () => {
  it('embeds the six brand faces as woff2 data URLs, in order', () => {
    const css = fontFacesCss();
    const faces = [...css.matchAll(FACE_RE)].map((m) => `${m[1]} ${m[2]}`);
    expect(faces).toEqual([
      'Rajdhani 500',
      'Rajdhani 600',
      'Rajdhani 700',
      'JetBrains Mono 400',
      'JetBrains Mono 700',
      'Orbitron 800',
    ]);
  });

  it('returns the identical string on a second call', () => {
    expect(fontFacesCss()).toBe(fontFacesCss());
  });

  it('puts the font faces before the first body rule in a rendered report', () => {
    const html = renderReport(doc);
    const style = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
    const fontAt = style.indexOf('@font-face');
    const bodyAt = style.search(/body ?\{/);
    expect(fontAt).toBeGreaterThanOrEqual(0);
    expect(bodyAt).toBeGreaterThan(fontAt);
  });

  it('never names Segoe UI, and names JetBrains Mono first wherever a stack falls back to monospace', () => {
    expect(REPORT_CSS).not.toContain('Segoe UI');
    const stacks = [...REPORT_CSS.matchAll(/font(?:-family)?:[^;}]*monospace[^;}]*/g)].map((m) => m[0]);
    expect(stacks.length).toBeGreaterThan(0);
    for (const stack of stacks) expect(stack).toMatch(/^font(?:-family)?:\s*(?:[\d.]+pt\s+)?"JetBrains Mono", monospace/);
  });
});
