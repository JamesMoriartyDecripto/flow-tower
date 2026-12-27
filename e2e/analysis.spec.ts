import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { expectNothingWiderThanWindow, openTrace, PAGE, trace, workspaces, type FlowTowerWindow } from './trace-helpers.ts';

/** The Analysis tab of the Trace workspace, driven by roles and labels. */

/** Opens the Analysis tab of the trace on screen. */
async function openAnalysis(page: Page) {
  await openTrace(page);
  await workspaces(page).getByRole('button', { name: 'Analysis', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Analysis' })).toBeVisible();
}

/** Opens every section of Analysis, so that its whole content is drawn. */
async function openEverySection(page: Page) {
  await page.getByRole('region', { name: 'Analysis' }).locator('details').evaluateAll((folds) => {
    for (const fold of folds) if (fold instanceof HTMLDetailsElement) fold.open = true;
  });
}

test('Analysis shows the cost card, and narrowing the range changes the count of events', async ({ page }) => {
  await openTrace(page);
  await workspaces(page).getByRole('button', { name: 'Analysis', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Did it work?', exact: true })).toBeVisible();

  const count = page.getByText(/^\d+ of \d+ events?$/);
  const before = await count.textContent();
  await page.getByRole('button', { name: 'End of the visible range' }).focus();
  for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowLeft');
  await expect(count).not.toHaveText(before ?? '');
});

test('Analysis asks the four questions in order, before the charts, and Did it work? has an answer', async ({ page }) => {
  await openAnalysis(page);
  const titles = [
    'Did it work?',
    'What went well, and what went wrong?',
    'What to improve in the tower?',
    'Is this normal?',
  ];
  const tops = await Promise.all(
    [...titles, 'Overview'].map(async (title) => (await page.getByRole('heading', { name: title, exact: true }).boundingBox())!.y),
  );
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  await expect(page.locator('p.answer')).toHaveText(/(Yes|Not yet|No|Not recorded)$/);
});

test('a click on a point of what went wrong selects its events in the time bar', async ({ page }) => {
  await openAnalysis(page);
  await page.locator('h3:text-is("Went wrong") + ul button.row').first().click();
  await expect(page.getByRole('region', { name: 'Time bar' })).toContainText(/picked events/);
});

test('a click on a point of what went well keeps Did it work? in view and selects its events', async ({ page }) => {
  await openAnalysis(page);
  await page.locator('h3:text-is("Went well") + ul button.row').first().click();
  await expect(page.getByRole('heading', { name: 'Did it work?', exact: true })).toBeInViewport();
  await expect(page.locator('.selection [role="status"]')).toContainText(/selected/);
  await page.locator('.selection').getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.locator('.selection')).toHaveCount(0);
});

test('the sections of Analysis are closed at first, and the Cost jump button opens Cost', async ({ page }) => {
  await openAnalysis(page);
  const cost = page.locator('details.fold').filter({ has: page.locator('.fold-name', { hasText: /^Cost$/ }) });
  await expect(page.locator('details').first()).not.toHaveAttribute('open');
  await expect(cost).not.toHaveAttribute('open');

  await page.getByRole('button', { name: 'Cost', exact: true }).click();
  await expect(cost).toHaveAttribute('open', '');
  await expect(cost.getByRole('heading', { name: 'What drove the cost?', exact: true })).toBeVisible();
});

test.describe('the analysis fits the window', () => {
  for (const [width, height] of [
    [1366, 768],
    [800, 600],
  ] as const) {
    test(`nothing is wider than ${width}x${height} on Analysis`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openAnalysis(page);
      await expectNothingWiderThanWindow(page, width);
    });
  }
});

test.describe('every section of the analysis fits the window', () => {
  for (const [width, height] of [
    [1600, 900],
    [1366, 768],
    [800, 600],
    [390, 800],
  ] as const) {
    test(`nothing is wider than ${width}x${height} with every section open`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openAnalysis(page);
      await openEverySection(page);
      await expectNothingWiderThanWindow(page, width);
    });
  }
});

test('a click on the name of a node opens the Tower tab with that node selected', async ({ page }) => {
  await page.goto(PAGE);
  await page.waitForFunction(() => {
    const state = (window as unknown as Partial<FlowTowerWindow>).__flowTower?.store.getState();
    return Boolean(state?.workspace && state.stack.length > 0);
  });
  const node = await page.evaluate(() => {
    const { workspace, stack } = (window as unknown as FlowTowerWindow).__flowTower.store.getState();
    const layer = workspace.towers[stack.at(-1)!].layers[0];
    return `${layer.id}.${layer.nodes[0].id}`;
  });
  await openTrace(page, node);
  await workspaces(page).getByRole('button', { name: 'Analysis', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Analysis' })).toBeVisible();
  await page.locator('.table-scroll tbody td:first-child button').first().click();
  await expect(trace(page)).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as FlowTowerWindow).__flowTower.store.getState().selected))
    .toBe(node);
});

test('each jump button opens its section', async ({ page }) => {
  await openAnalysis(page);
  const names = await page.locator('nav.jump button').allTextContents();
  for (const name of names) {
    await page.locator('nav.jump').getByRole('button', { name, exact: true }).click();
    const fold = page.locator('details.fold').filter({ has: page.locator('.fold-name', { hasText: new RegExp(`^${name}$`) }) });
    if (await fold.count()) await expect(fold).toHaveAttribute('open', '');
    else await expect(page.getByRole('heading', { name, exact: true }).first()).toBeInViewport();
  }
});

test('All the data sorts by cost, filters by a word and downloads a CSV with the column names', async ({ page }) => {
  await openAnalysis(page);
  await page.getByRole('button', { name: 'All the data', exact: true }).click();

  await page.locator('.data-scroll thead').getByRole('button', { name: 'Cost', exact: true }).click();
  await expect(page.locator('.data-scroll th').filter({ has: page.getByRole('button', { name: 'Cost', exact: true }) })).toHaveAttribute(
    'aria-sort',
    'ascending',
  );

  const rows = page.locator('.data-scroll tbody tr');
  const word = (await rows.first().innerText()).split(/\s+/)[0];
  await page.getByRole('searchbox', { name: 'Search the rows' }).fill(word);
  await expect(rows.first()).toContainText(word);
  const texts = await rows.allTextContents();
  expect(texts.every((t) => t.toLowerCase().includes(word.toLowerCase()))).toBe(true);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CSV', exact: true }).click();
  const file = await download;
  const [header] = (await readFile((await file.path())!, 'utf8')).split('\n');
  expect(header).toContain('Duration (ms)');
  expect(header).toContain('Cost (USD)');
  for (const label of await page.locator('.data-scroll thead th button').allTextContents()) {
    expect(header).toContain(label);
  }
});

test('a click on a grid cell of the objections picks its events in the time bar', async ({ page }) => {
  await openAnalysis(page);
  await page.getByRole('button', { name: 'Reviews', exact: true }).click();
  const reviews = page.locator('details.fold').filter({ has: page.locator('.fold-name', { hasText: /^Reviews$/ }) });
  await reviews.locator('td button').first().click();
  await expect(page.getByRole('region', { name: 'Time bar' })).toContainText(/picked events/);
});

test('the trend, its dots and the data table fit the panel at 1600x900', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await openAnalysis(page);
  await openEverySection(page);
  const panel = (await page.locator('section.panel').boundingBox())!;
  const table = (await page.locator('.data-scroll table').boundingBox())!;
  expect(table.width).toBeGreaterThanOrEqual(panel.width * 0.9);

  const frames = await page.locator('.trend').evaluateAll((els) =>
    els.map((el) => ({
      frame: el.getBoundingClientRect(),
      line: el.querySelector('.trend-line')?.getBoundingClientRect(),
    })),
  );
  for (const { frame, line } of frames) {
    expect(line).toBeDefined();
    expect(line!.left).toBeGreaterThanOrEqual(frame.left - 1);
    expect(line!.right).toBeLessThanOrEqual(frame.right + 1);
    expect(line!.top).toBeGreaterThanOrEqual(frame.top - 1);
    expect(line!.bottom).toBeLessThanOrEqual(frame.bottom + 1);
  }

  const dots = await page.locator('.trend button').evaluateAll((els) =>
    els.map((el) => {
      const box = el.getBoundingClientRect();
      return { width: box.width, height: box.height };
    }),
  );
  for (const dot of dots) expect(Math.abs(dot.width - dot.height)).toBeLessThanOrEqual(1);
});

test.describe('the analysis at 683x384, a 1366x768 screen at 200%', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 683, height: 384 });
    await openAnalysis(page);
    await openEverySection(page);
  });

  test('the text of Analysis is at least 12px as drawn', async ({ page }) => {
    const smallest = await page.getByRole('region', { name: 'Analysis' }).locator('*').evaluateAll((els) => {
      let min = Infinity;
      for (const el of els) {
        if (!Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '')) continue;
        let size = parseFloat(getComputedStyle(el).fontSize);
        for (let p = el.parentElement; p; p = p.parentElement) size *= parseFloat(getComputedStyle(p).zoom);
        min = Math.min(min, size);
      }
      return min;
    });
    expect(smallest).toBeGreaterThanOrEqual(12);
  });

  test('the scrolling part of the page is at least 150px high without the jump row', async ({ page }) => {
    const panel = (await page.locator('.panel-scroll').boundingBox())!;
    const jump = (await page.locator('nav.jump').boundingBox())!;
    expect(panel.height - jump.height).toBeGreaterThanOrEqual(150);
  });

  test('Did it work? and its line are in view', async ({ page }) => {
    await expect(page.locator('p.answer')).toBeInViewport();
    await expect(page.locator('p.answer + p')).toBeInViewport();
  });
});
