import type { Buffer } from 'node:buffer';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { BODIES, mockTraces } from './trace-data.ts';
import { PAGE, workspaces } from './trace-helpers.ts';

const PAPER = '/?analysis=1&source=squad&project=demo-shop&job=42';
const CARD_MAX_PX = (253 / 25.4) * 96;
const NO_BROWSER = { error: 'this server cannot print PDFs', reason: 'no browser', fallback: 'print' };

function pageCount(pdf: Buffer): number {
  return [...pdf.toString('latin1').matchAll(/\/Type\s*\/Page[^s]/g)].length;
}

async function figures(scope: Locator) {
  return {
    tiles: await scope.locator('.tile dd').allTextContents(),
    cards: await scope.locator('.card > .title').allTextContents(),
  };
}

async function openPaper(page: Page, query = '') {
  await page.goto(`${PAPER}${query}`);
  await page.waitForSelector('html[data-doc-ready="1"]', { timeout: 60_000 });
}

async function openAnalysisScreen(page: Page) {
  await page.goto(PAGE);
  await workspaces(page).getByRole('button', { name: 'Trace', exact: true }).click();
  await workspaces(page).getByRole('button', { name: 'Analysis', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Analysis' })).toBeVisible();
}

test.beforeEach(async ({ page }) => mockTraces(page.context(), { jobs: 1 }));

test('the figures on paper are those on screen, in the same order', async ({ page }) => {
  await openAnalysisScreen(page);
  const screen = await figures(page.getByRole('region', { name: 'Analysis' }));
  expect(screen.tiles.length, 'tiles on screen').toBeGreaterThan(0);

  await openPaper(page);
  expect(await figures(page.locator('main'))).toEqual(screen);
});

test('the paper holds no text of the records and asks the server for none', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (req) => asked.push(req.url()));
  await openPaper(page);

  expect(asked.filter((url) => new URL(url).pathname === '/api/traces/text')).toEqual([]);
  const text = (await page.locator('main').textContent()) ?? '';
  for (const body of BODIES.values()) expect(text).not.toContain(body.split('\n')[0]);
});

test('a part of the job says so on the paper, and the whole job does not', async ({ page }) => {
  await openPaper(page);
  await expect(page.locator('main')).not.toContainText('This PDF covers part of the job');

  await openPaper(page, '&from=0&to=0.5');
  await expect(page.locator('main')).toContainText('This PDF covers part of the job');
  await expect(page.locator('main')).toContainText('time 0%–50%');
});

test('nothing is cut on the printed page', async ({ page }) => {
  await openPaper(page);
  await page.emulateMedia({ media: 'print' });
  const main = page.locator('main');

  const box = await main.boundingBox();
  expect(box, 'main is drawn').not.toBeNull();
  const { x, y, width, height } = box!;

  const outside = await main.locator('.card, .head, .tile').evaluateAll((els, m) => els.filter((el) => {
    const r = el.getBoundingClientRect();
    return r.left < m.x - 1 || r.top < m.y - 1 || r.right > m.x + m.width + 1 || r.bottom > m.y + m.height + 1;
  }).map((el) => el.className), { x, y, width, height });
  expect(outside, 'cards, heads and tiles that end past main').toEqual([]);

  const tall = await main.locator('.card').evaluateAll((els, max) => els.filter((el) => el.getBoundingClientRect().height > max).length, CARD_MAX_PX);
  expect(tall, 'cards taller than 253 mm').toBe(0);

  const svgOutside = await main.locator('svg text').evaluateAll((els, mainRight) => els.filter((el) => el.getBoundingClientRect().right > mainRight + 1).map((el) => el.textContent), x + width);
  expect(svgOutside, 'svg text that ends past main').toEqual([]);

  const icon = await page.locator('main > .mark .mark-icon').boundingBox();
  const word = await page.locator('main > .mark .mark-word').boundingBox();
  expect(icon && word, 'the icon and the word of the letterhead are drawn').toBeTruthy();
  const centre = (b: { y: number; height: number }) => b.y + b.height / 2;
  expect(Math.abs(centre(icon!) - centre(word!)), 'icon and word share a line').toBeLessThan(4);
  expect(icon!.x + icon!.width, 'the icon ends before the word starts').toBeLessThanOrEqual(word!.x);
});

test('the printed page is a PDF of two pages or more, with its text in fonts', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'page.pdf is checked in Chromium only');
  await openPaper(page);
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  expect(pageCount(pdf), 'pages').toBeGreaterThanOrEqual(2);
  expect(pdf.toString('latin1'), 'a font, so the text is text').toContain('/Font');
});

test('the PDF button asks for this job with the hidden role and the search, and saves the answer', async ({ page }) => {
  await page.goto(PAGE);
  await workspaces(page).getByRole('button', { name: 'Trace', exact: true }).click();
  await page.getByRole('button', { name: 'architect', exact: true }).click();
  await page.getByLabel('Search events').fill('cart');
  await workspaces(page).getByRole('button', { name: 'Analysis', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Analysis' })).toBeVisible();

  await page.route('**/api/pdf**', (route) => route.fulfill({
    contentType: 'application/pdf',
    headers: { 'Content-Disposition': 'attachment; filename="analysis-test.pdf"' },
    body: '%PDF-1.4\n',
  }));
  const asked = page.waitForRequest((req) => new URL(req.url()).pathname === '/api/pdf');
  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PDF', exact: true }).click();

  const url = new URL((await asked).url());
  expect(url.searchParams.get('source')).toBe('squad');
  expect(url.searchParams.get('project')).toBe('demo-shop');
  expect(url.searchParams.get('job')).toBe('42');
  expect(url.searchParams.getAll('hide')).toEqual(['architect']);
  expect(url.searchParams.get('q')).toBe('cart');
  expect((await saved).suggestedFilename()).toBe('analysis-test.pdf');
});

test('without a browser on the server the message says so, and Print view opens the print page', async ({ page, errors }) => {
  await page.context().addInitScript(() => { window.print = () => {}; });
  await page.route('**/api/pdf**', (route) => route.fulfill({
    status: 501,
    contentType: 'application/json',
    body: JSON.stringify(NO_BROWSER),
  }));
  await openAnalysisScreen(page);
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  await expect(page.locator('.analysis-pdf [role="status"]')).toContainText('cannot print PDFs');
  errors.splice(0, errors.length, ...errors.filter((e) => !e.includes('status of 501')));

  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button', { name: 'Print view', exact: true }).click(),
  ]);
  await popup.waitForLoadState('domcontentloaded');
  const url = new URL(popup.url());
  expect(url.searchParams.get('analysis')).toBe('1');
  expect(url.searchParams.get('print')).toBe('1');
});

test('a job opened from a .tower file prints from a tab of its own, with no server call', async ({ page }) => {
  const asked: string[] = [];
  page.context().on('request', (req) => asked.push(req.url()));
  await page.context().addInitScript(() => { window.print = () => { document.documentElement.dataset.printed = '1'; }; });

  await page.goto(PAGE);
  await workspaces(page).getByRole('button', { name: 'Trace', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Time bar' })).toBeVisible();
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save without prompts' }).click();
  const file = await download;
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Open a file' }).click();
  await (await chooser).setFiles(await file.path());
  await expect(page.getByRole('heading', { name: 'Cart totals' })).toBeVisible();

  await workspaces(page).getByRole('button', { name: 'Analysis', exact: true }).click();
  const screen = await figures(page.getByRole('region', { name: 'Analysis' }));
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button', { name: 'PDF', exact: true }).click(),
  ]);
  await popup.waitForSelector('html[data-doc-ready="1"]', { timeout: 60_000 });

  expect(await figures(popup.locator('main'))).toEqual(screen);
  await expect(popup.locator('html')).toHaveAttribute('data-printed', '1');
  expect(asked.filter((url) => new URL(url).pathname === '/api/pdf')).toEqual([]);
});
