import { checkDocument, failedChecks, type CheckResult, type DomFacts, type WorkspaceFacts } from '../core/doc-check.ts';
import { towerDoc } from '../core/doc.ts';
import { fileKey } from '../core/docFiles.ts';
import { libraryDoc, libraryProjects } from '../core/docLibrary.ts';
import type { Workspace } from '../core/types.ts';
import { launchChromium } from './browser.ts';

/** The file-name slug; the app's own copy lives in exportSvg.ts, which Node cannot load here (extensionless imports). */
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'tower';

export const INSTALL_HINT = 'install a browser: npx playwright install chromium';

/** The slice of Playwright's Page the printed document uses; the real Page satisfies it. */
export interface DocPage {
  goto(url: string): Promise<unknown>;
  waitForSelector(selector: string, options: { timeout: number }): Promise<unknown>;
  evaluate(expression: string): Promise<unknown>;
  emulateMedia(options: { media: 'print' }): Promise<unknown>;
  pdf(options: { preferCSSPageSize: boolean; printBackground: boolean; outline: boolean; tagged: boolean }): Promise<Buffer>;
}

/** The page text, asked for in one round trip so the checks see one consistent snapshot. */
const PAGE_FACTS = `(() => {
  const main = document.querySelector('main');
  const text = (el) => (el ? el.textContent : '') ?? '';
  const layerTitles = [...document.querySelectorAll('main h3[id]')].map((h) => text(h).replace(/^L\\d+\\s*/, '').trim());
  const nodeLabels = [...document.querySelectorAll('main td.name')].map((td) => text(td).trim());
  const detailLabels = [...document.querySelectorAll('main .details h4')].map((el) => text(el).trim());
  const control = {};
  const table = document.querySelector('main .control');
  for (const row of table ? table.querySelectorAll('tr') : []) {
    const k = text(row.querySelector('th')).trim();
    const v = Number(text(row.querySelector('td')).trim());
    if (k === 'Layers') control.layers = v;
    if (k === 'Nodes') control.nodes = v;
    if (k === 'Sub-towers') control.subTowers = v;
  }
  // The tower id each chapter prints (data-tower), not its anchor: the check compares tower ids with tower ids.
  const chapters = [...document.querySelectorAll('main article.chapter[data-tower]')].map((a) => a.getAttribute('data-tower') || '');
  const appendix = [...document.querySelectorAll('main .file-entry')].map((el) => ({
    key: el.dataset.fileKey ?? '',
    printed: el.dataset.printed === '1',
  }));
  // Each chapter counts its own [data-chart] figures, so a chapter with none is not hidden by another's.
  const charts = [...document.querySelectorAll('main article.chapter[data-tower]')].map((a) => ({
    towerId: a.getAttribute('data-tower') || '',
    count: a.querySelectorAll('[data-chart]').length,
  }));
  // The appendix prints referenced files as source: JSON in a file is its content, not a rendering leak, so
  // the text the raw-JSON check reads leaves those blocks out (#277).
  let mainText = main ? main.innerText : '';
  for (const pre of document.querySelectorAll('main pre.file-text')) mainText = mainText.replace(pre.innerText, '');
  return {
    docError: document.documentElement.dataset.docError,
    buildingText: document.body.innerText.includes('Building the document'),
    mainText,
    layerTitles,
    nodeLabels: [...nodeLabels, ...detailLabels],
    hrefs: [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')),
    ids: [...document.querySelectorAll('[id]')].map((el) => el.id),
    control,
    chapters,
    appendix,
    charts,
  };
})()`;

/** Counts the page objects of a PDF file (`/Type /Page`, not `/Type /Pages`). */
export function pageCount(bytes: Buffer): number {
  return [...bytes.toString('latin1').matchAll(/\/Type\s*\/Page[^s]/g)].length;
}

/**
 * The workspace facts the checks compare the page with, from the same document the view prints. A library
 * (level 4) is checked project by project: each project's chapters, and the cover counts over all of them.
 */
export function workspaceFactsOf(workspace: Workspace, towerId: string, level: 1 | 2 | 3 | 4): WorkspaceFacts {
  const doc = level === 4
    ? libraryDoc(workspace, libraryProjects(workspace))
    : towerDoc(workspace, towerId, level);
  // Every printed tower, once each: a library lists the towers of every project.
  const towers = [...new Set(doc.chapters.map((c) => c.towerId))];
  return {
    towerId: level === 4 ? 'library' : towerId,
    chapters: doc.chapters.map((c) => ({
      towerId: c.towerId,
      layerTitles: c.layers.map((l) => l.title),
      nodeLabels: c.layers.flatMap((l) => l.nodes.map((n) => n.label)),
    })),
    counts: { layers: doc.control.layers, nodes: doc.control.nodes, subTowers: doc.control.subTowers },
    files: (doc.files ?? []).map((f) => fileKey(f)),
    towers,
    level,
  };
}

/**
 * Prints the document at `url` to a PDF in memory and runs every check on the page and the PDF. The PDF
 * is the caller's to write: only a run with no `failed` check should reach a file.
 */
export async function printDocument(page: DocPage, url: string, facts: WorkspaceFacts, timeoutMs: number): Promise<{
  bytes: Buffer;
  dom: DomFacts;
  results: CheckResult[];
  failed: CheckResult[];
}> {
  await page.goto(url);
  await page.waitForSelector('html[data-doc-ready="1"], html[data-doc-error]', { timeout: timeoutMs });
  const dom = await page.evaluate(PAGE_FACTS) as DomFacts;
  await page.emulateMedia({ media: 'print' });
  const bytes = await page.pdf({ preferCSSPageSize: true, printBackground: true, outline: true, tagged: true });
  const results = checkDocument(dom, { ...facts, pdfPages: pageCount(bytes) });
  return { bytes, dom, results, failed: failedChecks(results) };
}

/** The file name a PDF of this document gets: the tower's file name, or `library` for the whole library (level 4). */
export function pdfFileName(towerId: string, level: 1 | 2 | 3 | 4): string {
  if (level === 4) return 'library-level4.pdf';
  return `${slug(towerId.split('/').pop()!.replace(/\.tower\.yaml$/, ''))}-level${level}.pdf`;
}

export type PrintOutcome =
  | { kind: 'ok'; bytes: Buffer }
  | { kind: 'failed'; failed: CheckResult[] }
  | { kind: 'no-browser'; reason: string };

export type Printer = (url: string, facts: WorkspaceFacts) => Promise<PrintOutcome>;

/** Playwright is loaded only when a print runs, so a server without it still starts; null when it is missing. */
async function loadChromium() {
  try {
    return (await import('@playwright/test')).chromium;
  } catch {
    return null;
  }
}

/** Prints through headless Chromium and runs the checks; the browser is closed on every path. */
export function chromiumPrinter(timeoutMs: number): Printer {
  return async (url, facts) => {
    const chromium = await loadChromium();
    if (!chromium) return { kind: 'no-browser', reason: INSTALL_HINT };
    const browser = await launchChromium((options) => chromium.launch(options));
    if (!browser) return { kind: 'no-browser', reason: INSTALL_HINT };
    try {
      const page = await browser.newPage();
      const { bytes, failed } = await printDocument(page, url, facts, timeoutMs);
      return failed.length ? { kind: 'failed', failed } : { kind: 'ok', bytes };
    } finally {
      await browser.close();
    }
  };
}
