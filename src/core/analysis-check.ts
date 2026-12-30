/*
 * The blocking checks of an Analysis PDF. Pure: the printer collects the facts from the printed Analysis
 * page, this file says which check failed. Same rule as doc-check.ts: every check is listed, so one run
 * shows all the problems at once.
 */
import type { CheckResult } from './doc-check.ts';

/** What the printer read from the Analysis page. */
export interface AnalysisFacts {
  /** The `data-doc-error` message, or undefined when the page did not fail. */
  docError?: string;
  /** Whether the page reached its finished state. */
  ready: boolean;
  /** How many figures (`main .tile`) the page shows. */
  figures: number;
  /** Titles of the cards, heads and tiles that run past the page's right edge or their own box. */
  tooWide: string[];
  /** Titles of the cards taller than one printed page. */
  tooTall: string[];
}

const MAX_LISTED = 5;

function listed(titles: string[]): string {
  const head = titles.slice(0, MAX_LISTED).map((t) => `"${t}"`).join(', ');
  return titles.length > MAX_LISTED ? `${head} and ${titles.length - MAX_LISTED} more` : head;
}

/** Every Analysis check, in the order they are reported; `pages` is the page count of the written PDF. */
export function checkAnalysis(facts: AnalysisFacts, pages: number): CheckResult[] {
  return [
    {
      name: 'analysis rendered',
      ok: facts.ready && !facts.docError,
      detail: facts.docError ?? '',
    },
    {
      name: 'the figures are shown',
      ok: facts.figures > 0,
      detail: facts.figures > 0 ? '' : 'no figure on the page',
    },
    {
      name: 'nothing is wider than the page',
      ok: facts.tooWide.length === 0,
      detail: facts.tooWide.length ? listed(facts.tooWide) : '',
    },
    {
      name: 'every chart fits one page',
      ok: facts.tooTall.length === 0,
      detail: facts.tooTall.length ? listed(facts.tooTall) : '',
    },
    {
      name: 'the PDF has pages',
      ok: pages > 0,
      detail: pages > 0 ? '' : 'no pages in the PDF',
    },
  ];
}
