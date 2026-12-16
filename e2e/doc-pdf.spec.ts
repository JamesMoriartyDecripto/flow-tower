import { mkdirSync, readFileSync, statSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, openProject, test, ws } from './fixtures.ts';

/**
 * The document view (?doc=…&level=N) is what the PDF menu prints: its HTML must hold every node, its
 * anchors must resolve, and page.pdf must produce real files at each level.
 *
 * The 3D figures are SVG drawn from the layout, so no load waits on WebGL.
 */

const PDF_DIR = 'test-results/pdf';
const TOWERS = ['dev-squad', 'game-studio'];
const READY_MS = 60_000;

interface Ws { towers: Record<string, { name: string; layers: { title: string; nodes: { label: string }[] }[] }>; projects: string[] }

/** The workspace the dev server serves: the test reads it, so the expectations follow the examples. */
async function workspace(page: Page): Promise<Ws> {
  const res = await page.request.get('/api/workspace');
  expect(res.ok()).toBe(true);
  return (await res.json()) as Ws;
}

/** Workspace ids are file paths (`dev-squad/dev-squad.tower.yaml`), so a tower is found by its folder prefix. */
function towerIdFor(ws: Ws, folder: string): string {
  const id = Object.keys(ws.towers).find((k) => k.startsWith(`${folder}/`));
  expect(id, `a tower under ${folder}/`).toBeDefined();
  return id!;
}

/** Counts the page objects in a PDF file (`/Type /Page`, not `/Type /Pages`). */
function pageCount(path: string): number {
  return [...readFileSync(path).toString('latin1').matchAll(/\/Type\s*\/Page[^s]/g)].length;
}

/** Every in-page link must point at an id that exists, or the printed PDF has dead references. */
async function expectNoDeadLinks(page: Page): Promise<void> {
  const hrefs = await page.locator('a[href^="#"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
  for (const href of hrefs) {
    const id = decodeURIComponent(href.slice(1));
    expect(await page.locator(`[id="${id}"]`).count(), `anchor ${href} has a target`).toBeGreaterThan(0);
  }
}

test('the document view shows every node of the root tower, with anchors and a diagram per layer', async ({ page }) => {
  const all = await workspace(page);
  const root = all.towers[towerIdFor(all, 'dev-squad')];
  await page.goto('/?doc=dev-squad&level=2');
  await page.waitForSelector('html[data-doc-ready="1"]', { timeout: 60_000 });

  const text = await page.locator('main').innerText();
  for (const layer of root.layers) {
    for (const node of layer.nodes) expect(text, `node "${node.label}" on the page`).toContain(node.label);
  }

  await expectNoDeadLinks(page);

  // Level 2 has no node sheets, so a node link there would be a dead one.
  expect(await page.locator('main a[href^="#node-"]').count(), 'no node sheet links at level 2').toBe(0);
  // Structured values are printed as text, never as raw JSON.
  expect(text, 'no raw JSON in the document').not.toContain('{"');

  expect(await page.locator('main svg').count(), 'inline diagram per layer').toBeGreaterThanOrEqual(root.layers.length);
  mkdirSync('test-results', { recursive: true });
  await page.screenshot({ path: 'test-results/doc-level2.png', fullPage: true });
});

test('the overview charts: the root chapter has the layer matrix and the sub-tower tree', async ({ page }) => {
  await page.goto('/?doc=dev-squad&level=2');
  await page.waitForSelector('html[data-doc-ready="1"]', { timeout: 60_000 });
  const root = page.locator('main article.chapter').first();
  await expect(root.locator('[data-chart="matrix"]'), 'the layer-to-layer matrix').toHaveCount(1);
  await expect(root.locator('[data-chart="tree"]'), 'the sub-tower tree').toHaveCount(1);
  // Every chapter at level 2 holds at least the five overview charts, so none prints bare.
  const counts = await page.locator('main article.chapter').evaluateAll((as) =>
    as.map((a) => a.querySelectorAll('[data-chart]').length));
  for (const n of counts) expect(n, 'charts in a chapter').toBeGreaterThanOrEqual(5);
});

test('every chart table fits its card: no table is wider than the card that holds it', async ({ page }) => {
  await page.goto('/?doc=dev-squad&level=2');
  await page.waitForSelector('html[data-doc-ready="1"]', { timeout: 60_000 });
  const tables = page.locator('.chart-card table');
  const n = await tables.count();
  expect(n, 'the chapters have chart tables').toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    const fits = await tables.nth(i).evaluate((t) => {
      const card = t.closest('.chart-card') as HTMLElement;
      return { scroll: (t as HTMLElement).scrollWidth, client: card.clientWidth };
    });
    expect(fits.scroll, `table ${i} is not wider than its card`).toBeLessThanOrEqual(fits.client);
  }
});

test('the cover carries one wordmark, and the running header comes from the page margin under print', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'print media and the margin boxes are checked in Chromium only');
  const all = await workspace(page);
  const title = all.towers[towerIdFor(all, 'dev-squad')].name;
  await page.goto('/?doc=dev-squad&level=2');
  await page.waitForSelector('html[data-doc-ready="1"]', { timeout: 60_000 });
  // The wordmark is real text: selectable and searchable in the PDF. The cover has one mark, not two.
  await expect(page.locator('main .cover .mark-word')).toHaveText('FLOW//TOWER');
  await expect(page.locator('main .cover .mark')).toHaveCount(1);

  // The running header is drawn by CSS @page margin boxes, so the old on-page header must not show in print.
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('main .letterhead')).toBeHidden();
  const running = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--doc-running'));
  expect(running, 'the running header names the tower').toContain(title.toUpperCase());
  await page.emulateMedia({ media: 'screen' });
  await expect(page.locator('main .letterhead')).toBeVisible();
});

/** The document control table's fingerprint cell: 16 lower-case hex digits, the first of a sha256. */
async function fingerprintOf(page: Page, url: string): Promise<string> {
  await page.goto(url);
  await page.waitForSelector('html[data-doc-ready="1"]', { timeout: 60_000 });
  const cell = page.locator('[data-field="fingerprint"]');
  await expect(cell).toHaveCount(1);
  return (await cell.innerText()).trim();
}

test('the document control table shows a 16-hex fingerprint, the same on every load', async ({ page }) => {
  const url = '/?doc=dev-squad&level=2';
  const first = await fingerprintOf(page, url);
  expect(first).toMatch(/^[0-9a-f]{16}$/);
  const second = await fingerprintOf(page, url);
  expect(second, 'the same URL loaded twice gives the same fingerprint').toBe(first);
});

test('the full document links node names to their sheets and prints no raw JSON', async ({ page }) => {
  await page.goto('/?doc=dev-squad&level=3');
  await page.waitForSelector('html[data-doc-ready="1"]', { timeout: 60_000 });
  // The file appendix prints real file text (squad.example.json, a JSON verdict in roles/reviewer.md),
  // which is not raw JSON leaking from the tower, so it is left out of the text checked here (#277).
  const text = await page.locator('main').evaluate((m) => {
    const c = m.cloneNode(true) as HTMLElement;
    c.querySelectorAll('.file-entry').forEach((e) => e.remove());
    return c.innerText || c.textContent || '';
  });
  expect(text, 'no raw JSON in the document').not.toContain('{"');
  expect(await page.locator('main a[href^="#node-"]').count(), 'node names link to their sheets').toBeGreaterThan(0);
  await expectNoDeadLinks(page);
});

test('the printed page is no wider than an A4 column', async ({ page }) => {
  await page.setViewportSize({ width: 688, height: 950 });
  await page.goto('/?doc=game-studio&level=3');
  await page.waitForSelector('html[data-doc-ready="1"]', { timeout: READY_MS });
  await page.emulateMedia({ media: 'print' });
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, 'the page fits the A4 column, so Chromium does not shrink it').toBeLessThanOrEqual(688);
  await expect(page.locator('main'), 'the link list prints no bare arrow glyph').not.toContainText('→');
});

test('the project files appendix prints the full text of a referenced file, with line numbers', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?doc=dev-squad&level=3');
  await page.waitForSelector('html[data-doc-ready="1"]', { timeout: 110_000 });
  const entry = page.locator('main .file-entry[data-file-key$=":: roles/triage.md"]');
  await expect(entry, 'roles/triage.md is in the appendix').toHaveCount(1);
  // The first line of roles/triage.md is its heading; the printed text must carry it.
  await expect(entry.locator('.file-text'), 'the text starts with the role heading').toContainText('# Triage');
  await expect(entry.locator('.file-text .file-no').first(), 'the text has line numbers').toHaveText('1');
  const shown = await entry.locator('.file-text').innerText();
  expect(shown.length, 'the full text, not a stub').toBeGreaterThan(100);
  expect(entry.locator('.file-skipped')).toHaveCount(0);
});

test('the document prints to PDF at each level, and the full one is larger', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'page.pdf works in Chromium only');
  test.setTimeout(300_000);
  mkdirSync(PDF_DIR, { recursive: true });
  const all = await workspace(page);

  for (const folder of TOWERS) {
    const tower = towerIdFor(all, folder);
    const sizes: Record<number, number> = {};
    const pages: Record<number, number> = {};
    for (const level of [1, 2, 3]) {
      await page.goto(`/?doc=${folder}&level=${level}`);
      await page.waitForSelector('html[data-doc-ready="1"]', { timeout: READY_MS });
      // A half-built page must never be printed: the placeholder is gone and the document is in place.
      await expect(page.getByText('Building the document…')).toHaveCount(0);
      await expect(page.locator('main.doc')).toHaveCount(1);
      await page.emulateMedia({ media: 'print' });
      const path = `${PDF_DIR}/${folder}-level${level}.pdf`;
      await page.pdf({ path, preferCSSPageSize: true, printBackground: true, outline: true, tagged: true });
      sizes[level] = statSync(path).size;
      pages[level] = pageCount(path);
      expect(sizes[level], `${path} is a real document (${tower})`).toBeGreaterThan(10 * 1024);
      await page.emulateMedia({ media: 'screen' });
    }
    expect(sizes[3], `${folder}: level 3 is larger than level 2`).toBeGreaterThan(sizes[2]);
    expect(pages[3], `${folder}: level 3 has more pages than level 2`).toBeGreaterThan(pages[2]);
  }
});

test('the 3D figures are vector: one SVG per chapter and no raster image', async ({ page }) => {
  await page.goto('/?doc=dev-squad&level=2');
  await page.waitForSelector('html[data-doc-ready="1"]', { timeout: READY_MS });
  const chapters = page.locator('main article.chapter');
  expect(await chapters.count(), 'root and sub-tower chapters').toBeGreaterThanOrEqual(2);
  const counts = await chapters.evaluateAll((as) => as.map((a) => a.querySelectorAll('figure.tower-figure svg').length));
  for (const n of counts) expect(n, 'one 3D figure per chapter').toBe(1);
  const figures = chapters.locator('figure.tower-figure svg');
  for (let i = 0; i < counts.length; i++) {
    expect(await figures.nth(i).innerHTML(), `figure ${i} holds the iso layer`).toContain('class="iso-layer"');
  }
  await expect(page.locator('main img'), 'no raster image').toHaveCount(0);
});

test('the library (level 4) prints every named project with its own cover, and no dead link', async ({ page, browserName }) => {
  await page.goto('/?doc=library&level=4&projects=dev-squad,game-studio');
  await page.waitForSelector('html[data-doc-ready="1"]', { timeout: 60_000 });
  await expect(page.getByText('Building the document…')).toHaveCount(0);
  await expect(page.locator('main.doc.level-4')).toHaveCount(1);
  // One library cover, then one project cover per named project: the wordmark appears once per cover.
  await expect(page.locator('main .library-project .cover')).toHaveCount(2);
  await expect(page.locator('main > .cover')).toHaveCount(1);
  await expectNoDeadLinks(page);
  expect(await page.locator('main a[href^="#"]').count(), 'the library has contents links').toBeGreaterThan(0);

  if (browserName !== 'chromium') return;
  test.setTimeout(120_000);
  mkdirSync(PDF_DIR, { recursive: true });
  await page.emulateMedia({ media: 'print' });
  const path = `${PDF_DIR}/library-level4.pdf`;
  await page.pdf({ path, preferCSSPageSize: true, printBackground: true, outline: true, tagged: true });
  expect(statSync(path).size, 'the library PDF is a real document').toBeGreaterThan(10 * 1024);
  expect(pageCount(path), 'the library PDF has more pages than one project').toBeGreaterThan(2);
});

test('the PDF button opens the menu, and Print view opens the document in a new page', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'the PDF menu is checked in Chromium only');
  // Stop the print dialog: the new page would otherwise call window.print once it is ready.
  await page.context().addInitScript(() => { window.print = () => {}; });
  const id = ws.projects.find((p) => p.startsWith('dev-squad/'))!;
  await openProject(page, id);

  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  const menu = page.getByRole('dialog', { name: 'Documentation as PDF' });
  await expect(menu).toBeVisible();

  const row = menu.locator('.pdf-menu-list > div').filter({ has: page.getByRole('button', { name: /^Overview/ }) });
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    row.getByRole('button', { name: 'Print view' }).click(),
  ]);
  await popup.waitForLoadState('domcontentloaded');
  const url = new URL(popup.url());
  expect(url.searchParams.get('doc')).toBeTruthy();
  expect(url.searchParams.get('level')).toBe('2');
  await expect(menu).toHaveCount(0);
});

test('the PDF menu downloads the document', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'the PDF menu is checked in Chromium only');
  test.setTimeout(150_000);
  const id = ws.projects.find((p) => p.startsWith('dev-squad/'))!;
  await openProject(page, id);
  await page.keyboard.press('d');
  const menu = page.getByRole('dialog', { name: 'Documentation as PDF' });
  await expect(menu).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 120_000 }),
    menu.getByRole('button', { name: /^Overview/ }).click(),
  ]);
  expect(download.suggestedFilename(), 'the file is named by its level').toMatch(/-level2\.pdf$/);
  const path = await download.path();
  expect(path, 'the download finished').toBeTruthy();
  const bytes = readFileSync(path!);
  expect(bytes.subarray(0, 4).toString('latin1'), 'the file is a PDF').toBe('%PDF');
  expect(bytes.length, 'the PDF is a real document').toBeGreaterThan(10 * 1024);
});

test('the PDF menu falls back to the print view when the server cannot print', async ({ page, context, browserName, errors }) => {
  test.skip(browserName !== 'chromium', 'the PDF menu is checked in Chromium only');
  await context.addInitScript(() => { window.print = () => {}; });
  await page.route('**/api/pdf**', (route) => route.fulfill({
    status: 501,
    contentType: 'application/json',
    body: JSON.stringify({ error: 'this server cannot print PDFs', reason: 'no browser', fallback: 'print' }),
  }));
  const id = ws.projects.find((p) => p.startsWith('dev-squad/'))!;
  await openProject(page, id);
  await page.keyboard.press('d');
  const menu = page.getByRole('dialog', { name: 'Documentation as PDF' });
  await expect(menu).toBeVisible();

  const row = menu.locator('.pdf-menu-list > div').filter({ has: page.getByRole('button', { name: /^Overview/ }) });
  await row.getByRole('button', { name: /^Overview/ }).click();
  await expect(menu.getByRole('status')).toContainText('cannot print PDFs');
  errors.splice(0, errors.length, ...errors.filter((e) => !e.includes('status of 501')));

  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    row.getByRole('button', { name: 'Print view' }).click(),
  ]);
  await popup.waitForLoadState('domcontentloaded');
  const url = new URL(popup.url());
  expect(url.searchParams.get('level')).toBe('2');
  expect(url.searchParams.get('print')).toBe('1');
});
