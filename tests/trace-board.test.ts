import { createElement as h } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Bar } from '../src/app/trace/chartParts';
import { Chart, Mark, fitText } from '../src/app/trace/board/Chart';

describe('chart frame', () => {
  it('draws at 720px before it is measured and hands that width to its children', () => {
    const html = renderToStaticMarkup(h(Chart, { label: 'cost', height: 100, children: (width: number) => h('text', null, String(width)) }));
    expect(html).toContain('width="720"');
    expect(html).toContain('>720</text>');
    expect(html).not.toContain('viewBox');
  });

  it('makes a marked point with onPick a button named by its tip', () => {
    const html = renderToStaticMarkup(h(Mark, { tip: 'coder: $1.00', onPick: () => {}, children: null }));
    expect(html).toContain('role="button"');
    expect(html).toContain('aria-label="coder: $1.00"');
  });

  it('makes a marked point without onPick an image named by its tip', () => {
    const html = renderToStaticMarkup(h(Mark, { tip: 'coder: $1.00', children: null }));
    expect(html).toContain('role="img"');
    expect(html).not.toContain('role="button"');
  });

  it('makes a bar with onPick a button and keeps a bar without it a div', () => {
    const parts = [{ value: 1, color: 'red', tip: 'a' }];
    const picked = renderToStaticMarkup(h(Bar, { name: 'coder', parts, max: 1, label: '$1', onPick: () => {}, tip: 'coder' }));
    expect(picked).toMatch(/^<button[^>]* class="bar row"/);
    const plain = renderToStaticMarkup(h(Bar, { name: 'coder', parts, max: 1, label: '$1' }));
    expect(plain).toMatch(/^<div class="bar"/);
  });

  it('cuts text to the room it has and gives up under 24px', () => {
    expect(fitText('abcdefghijklmnop', 66)).toBe('abcdefghi…');
    expect(fitText('abcdefghijklmnop', 200)).toBe('abcdefghijklmnop');
    expect(fitText('abcdefghijklmnop', 23)).toBe('');
  });
});
