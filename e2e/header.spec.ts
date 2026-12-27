import type { Locator, Page } from '@playwright/test';
import { towerPath } from '../src/app/graph.ts';
import type { Workspace } from '../src/core/types.ts';
import { expect, state, test } from './fixtures.ts';

/** The top bar (#535) at the widths where the breadcrumb and the controls were lost: the path stays reachable. */

const WIDTHS = [1280, 800, 390];
const HEIGHT = 800;

/** Opens the first tower that no project lists, through its parents, and returns the workspace and the path. */
async function openNested(page: Page): Promise<{ ws: Workspace; path: string[] }> {
  await page.goto('/?tower=team-hub&quality=eco');
  await expect.poll(async () => (await state(page)).stack.length).toBeGreaterThan(0);
  const ws = await page.evaluate<Workspace>('window.__flowTower.store.getState().workspace');
  const path = Object.keys(ws.towers)
    .filter((id) => !ws.projects.includes(id))
    .map((id) => towerPath(ws, id))
    .find((p): p is string[] => p !== undefined && p.length > 1);
  if (!path) throw new Error('no nested tower in the workspace');
  await page.evaluate(`window.__flowTower.store.getState().openPath(${JSON.stringify(path)})`);
  return { ws, path };
}

/** Opens the first project of the library, which has no parent, and returns its path. */
async function openProject(page: Page): Promise<string[]> {
  await page.goto('/?tower=team-hub&quality=eco');
  await expect.poll(async () => (await state(page)).stack.length).toBeGreaterThan(0);
  const ws = await page.evaluate<Workspace>('window.__flowTower.store.getState().workspace');
  const path = [ws.projects[0]];
  await page.evaluate(`window.__flowTower.store.getState().openPath(${JSON.stringify(path)})`);
  return path;
}

/** The space between the right edge of the top bar and the right edge of the settings button. */
async function gearGap(page: Page): Promise<number> {
  const [bar, gear] = await Promise.all([page.locator('.topbar').boundingBox(), page.locator('button.gear').boundingBox()]);
  expect(bar).not.toBeNull();
  expect(gear).not.toBeNull();
  return bar!.x + bar!.width - (gear!.x + gear!.width);
}

/** The box of an element lies inside the window's width. */
async function expectInWindow(locator: Locator, width: number) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width);
}

for (const width of WIDTHS) {
  test(`at ${width}px the current tower name is inside the window`, async ({ page }) => {
    await page.setViewportSize({ width, height: HEIGHT });
    await openNested(page);
    const current = page.locator('nav.crumbs button.current');
    await current.scrollIntoViewIfNeeded();
    await expectInWindow(current, width);
  });

  test(`at ${width}px the name above opens that tower`, async ({ page }) => {
    await page.setViewportSize({ width, height: HEIGHT });
    const { ws, path } = await openNested(page);
    const parentId = path[path.length - 2];
    const parent = page.locator('nav.crumbs').getByRole('button', { name: ws.towers[parentId]?.name ?? parentId, exact: true });
    await parent.scrollIntoViewIfNeeded();
    await parent.click();
    await expect.poll(async () => (await state(page)).stack).toEqual(path.slice(0, -1));
  });

  test(`at ${width}px the settings button is reachable and opens its panel`, async ({ page }) => {
    await page.setViewportSize({ width, height: HEIGHT });
    await openNested(page);
    const gear = page.locator('button.gear');
    await gear.click();
    await expect(page.getByRole('dialog', { name: 'Settings', exact: true })).toBeVisible();
  });
}

for (const width of [1440, 1920, 2560]) {
  test(`at ${width}px with one name the settings button sits at the right edge`, async ({ page }) => {
    await page.setViewportSize({ width, height: HEIGHT });
    await openProject(page);
    expect(await gearGap(page)).toBeLessThanOrEqual(24);
  });
}

for (const width of [390, 640, 800, 1280, 1366, 1920, 2560]) {
  test(`at ${width}px the settings, the microphone and LIVE are inside the window without scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height: HEIGHT });
    await openNested(page);
    await expectInWindow(page.locator('button.gear'), width);
    await expectInWindow(page.locator('.topbar-fixed button.live'), width);
    const mic = page.locator('.topbar-fixed button.mic');
    if ((await mic.count()) > 0) await expectInWindow(mic, width);
    expect(await gearGap(page)).toBeLessThanOrEqual(24);
  });

  test(`at ${width}px the current tower name does not overlap the fixed controls`, async ({ page }) => {
    await page.setViewportSize({ width, height: HEIGHT });
    await openNested(page);
    const [current, fixed] = await Promise.all([
      page.locator('nav.crumbs button.current').boundingBox(),
      page.locator('.topbar-fixed').boundingBox(),
    ]);
    expect(current).not.toBeNull();
    expect(fixed).not.toBeNull();
    expect(current!.x + current!.width).toBeLessThanOrEqual(fixed!.x);
  });
}

test('at 390px the scroller is at least 120px wide', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: HEIGHT });
  await openNested(page);
  const box = await page.locator('.topbar-scroll').boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(120);
});

/** Replaces the issues of the open tower with a new list, so the store notifies its subscribers. */
async function setTowerIssues(page: Page, issues: object[]) {
  await page.evaluate(`(() => {
    const s = window.__flowTower.store;
    const { workspace, stack } = s.getState();
    const id = stack[stack.length - 1];
    const tower = workspace.towers[id];
    s.setState({ workspace: { ...workspace, towers: { ...workspace.towers, [id]: { ...tower, issues: ${JSON.stringify(issues)} } } } });
  })()`);
}

test('at 800px a tower with only notes opens its validation panel from the info chip', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: HEIGHT });
  await openNested(page);
  await setTowerIssues(page, [{ level: 'info', message: 'Only a note here' }]);
  await expect(page.locator('button.issues-btn .info-only')).toBeVisible();
  await page.locator('button.issues-btn').click();
  await expect(page.locator('.issues .issue', { hasText: 'Only a note here' })).toBeVisible();
});

test('at 800px a tower with no issues hides the validation button', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: HEIGHT });
  await openNested(page);
  await setTowerIssues(page, []);
  await expect(page.locator('button.issues-btn')).toBeHidden();
});

test('at 800px a wheel over the header leaves the settings where they were', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: HEIGHT });
  await openNested(page);
  const gear = page.locator('button.gear');
  const before = await gear.boundingBox();
  await page.locator('.topbar-scroll').hover();
  await page.mouse.wheel(0, 300);
  await expect.poll(async () => (await gear.boundingBox())!.x).toBe(before!.x);
});

for (const width of [1920, 2560]) {
  test(`at ${width}px with the nested tower the settings button sits at the right edge`, async ({ page }) => {
    await page.setViewportSize({ width, height: HEIGHT });
    await openNested(page);
    expect(await gearGap(page)).toBeLessThanOrEqual(24);
  });
}

test('at 1920px with one name the top bar shows no overflow fades', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: HEIGHT });
  await openProject(page);
  const bar = page.locator('.topbar');
  await expect(bar).not.toHaveClass(/more-left/);
  await expect(bar).not.toHaveClass(/more-right/);
});

test('at 640px with the nested tower the top bar shows the right fade', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: HEIGHT });
  await openNested(page);
  await expect(page.locator('.topbar')).toHaveClass(/more-right/);
});

test('after the window narrows to 390px the current tower name is inside the window', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: HEIGHT });
  await openNested(page);
  await page.setViewportSize({ width: 390, height: HEIGHT });
  const current = page.locator('nav.crumbs button.current');
  await expect
    .poll(async () => {
      const box = await current.boundingBox();
      return box !== null && box.x >= 0 && box.x + box.width <= 390;
    })
    .toBe(true);
});

test('at 640px a vertical wheel over the header scrolls the breadcrumb sideways', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: HEIGHT });
  await openNested(page);
  const scroller = page.locator('.topbar-scroll');
  const before = await scroller.evaluate((el) => el.scrollLeft);
  await scroller.hover();
  await page.mouse.wheel(0, 300);
  await expect.poll(() => scroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(before);
});
