import { describe, expect, it } from 'vitest';
import { checkAnalysis, type AnalysisFacts } from '../src/core/analysis-check';

const good: AnalysisFacts = { ready: true, figures: 4, tooWide: [], tooTall: [] };

const byName = (facts: AnalysisFacts, pages: number) =>
  Object.fromEntries(checkAnalysis(facts, pages).map((r) => [r.name, r]));

describe('checkAnalysis', () => {
  it('passes every check on a good page and a PDF with pages', () => {
    expect(checkAnalysis(good, 2).every((r) => r.ok)).toBe(true);
  });

  it('fails the render check with the docError as its detail', () => {
    const r = byName({ ...good, docError: 'boom' }, 2)['analysis rendered'];
    expect(r).toMatchObject({ ok: false, detail: 'boom' });
  });

  it('fails the render check when the page is not ready', () => {
    expect(byName({ ...good, ready: false }, 2)['analysis rendered'].ok).toBe(false);
  });

  it('fails the figures check when there is no figure, and passes with one', () => {
    expect(byName({ ...good, figures: 0 }, 2)['the figures are shown'].ok).toBe(false);
    expect(byName({ ...good, figures: 1 }, 2)['the figures are shown'].ok).toBe(true);
  });

  it('lists up to five wide titles and says how many more', () => {
    const tooWide = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const r = byName({ ...good, tooWide }, 2)['nothing is wider than the page'];
    expect(r).toMatchObject({ ok: false, detail: '"a", "b", "c", "d", "e" and 2 more' });
  });

  it('names the tall charts that do not fit one page', () => {
    const r = byName({ ...good, tooTall: ['Load'] }, 2)['every chart fits one page'];
    expect(r).toMatchObject({ ok: false, detail: '"Load"' });
  });

  it('fails the pages check for a PDF with no page', () => {
    expect(byName(good, 0)['the PDF has pages'].ok).toBe(false);
    expect(byName(good, 1)['the PDF has pages'].ok).toBe(true);
  });
});
