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

test('Analysis says how the job ended and what to improve', async ({ page }) => {
  await openAnalysis(page);
  await expect(page.locator('p.answer')).not.toBeEmpty();
  await expect(page.getByRole('heading', { name: 'What to improve', exact: true })).toBeVisible();
});

test('narrowing the range changes the count of events', async ({ page }) => {
  await openAnalysis(page);
  const count = page.getByText(/^\d+ of \d+ events?$/);
  const before = await count.textContent();
  await page.getByRole('button', { name: 'End of the visible range' }).focus();
  for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowLeft');
  await expect(count).not.toHaveText(before ?? '');
});

test('a click on a point of what went wrong selects its events in the time bar', async ({ page }) => {
  await openAnalysis(page);
  await page.locator('h3:text-is("Went wrong") + ul button.row').first().click();
  await expect(page.getByRole('region', { name: 'Time bar' })).toContainText(/picked events/);
});

test('a click on a point of what went well selects its events in the selection bar', async ({ page }) => {
  await openAnalysis(page);
  await page.locator('h3:text-is("Went well") + ul button.row').first().click();
  await expect(page.locator('.selection [role="status"]')).toContainText(/selected/);
  await page.locator('.selection').getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.locator('.selection')).toHaveCount(0);
});

test('a click on a run of the first chart selects its events in the time bar', async ({ page }) => {
  await openAnalysis(page);
  await page.locator('section[aria-label="Time"] g.mark.pick').first().click();
  await expect(page.getByRole('region', { name: 'Time bar' })).toContainText(/picked events/);
});

test('a click on a node of a flow selects its events in the time bar', async ({ page }) => {
  await openAnalysis(page);
  await page.locator('section[aria-label="Money"] g.mark.pick rect').first().click();
  await expect(page.getByRole('region', { name: 'Time bar' })).toContainText(/picked events/);
});

test('each jump button brings the first card of its section into view', async ({ page }) => {
  await openAnalysis(page);
  const names = await page.locator('nav.jump button').allTextContents();
  for (const name of names) {
    await page.locator('nav.jump').getByRole('button', { name, exact: true }).click();
    await expect(page.locator(`section[aria-label="${name}"] > :first-child`).first()).toBeInViewport();
  }
});

test.describe('the analysis fits the window', () => {
  for (const [width, height] of [
    [1600, 900],
    [1366, 768],
    [800, 600],
    [390, 800],
  ] as const) {
    test(`nothing is wider than ${width}x${height} on Analysis`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openAnalysis(page);
      await expectNothingWiderThanWindow(page, width);
    });
  }
});

test.describe('the chart text of the board', () => {
  for (const [width, height] of [
    [1600, 900],
    [390, 800],
  ] as const) {
    test(`does not collide or leave its chart at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openAnalysis(page);
      const problems = await page.locator('.board .chart svg').evaluateAll((svgs) => {
        const found = [];
        for (const svg of svgs) {
          const box = svg.getBoundingClientRect();
          const texts = Array.from(svg.querySelectorAll('text'))
            .map((t) => ({ name: t.textContent, rect: t.getBoundingClientRect() }))
            .filter((t) => t.rect.width > 0 && t.rect.height > 0);
          for (const t of texts) {
            const r = t.rect;
            if (r.left < box.left - 0.5 || r.right > box.right + 0.5 || r.top < box.top - 0.5 || r.bottom > box.bottom + 0.5) {
              found.push(`"${t.name}" leaves its chart`);
            }
          }
          for (let i = 0; i < texts.length; i++) {
            for (let j = i + 1; j < texts.length; j++) {
              const a = texts[i].rect;
              const b = texts[j].rect;
              const across = Math.min(a.right, b.right) - Math.max(a.left, b.left);
              const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
              if (across > 2 && down > 4) found.push(`"${texts[i].name}" overlaps "${texts[j].name}"`);
            }
          }
        }
        return found;
      });
      expect(problems).toEqual([]);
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
  await page.getByRole('button', { name: 'All the data', exact: true }).click();
  await page.getByRole('button', { name: 'Parts of the tower', exact: true }).click();
  await page.locator('.table-scroll tbody td:first-child button').first().click();
  await expect(trace(page)).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as FlowTowerWindow).__flowTower.store.getState().selected))
    .toBe(node);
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

test.describe('the analysis at 683x384, a 1366x768 screen at 200%', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 683, height: 384 });
    await openAnalysis(page);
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

  test('the verdict of the job is in view', async ({ page }) => {
    await expect(page.locator('p.answer')).toBeInViewport();
  });
});
