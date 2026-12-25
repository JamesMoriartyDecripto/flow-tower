import type { Page } from '@playwright/test';
import { expect, openProject, pressUntil, state, test, ws } from './fixtures.ts';

/** Camera distance and target through react-three-fiber's live state (CameraControls is the default controls). */
const camera = (page: Page) => page.evaluate(() => {
  const c = (window as unknown as { __flowTower: { three: { get(): { controls: { distance: number; getTarget(v: object): { x: number; y: number; z: number } } } } } })
    .__flowTower.three.get().controls;
  const t = c.getTarget({ x: 0, y: 0, z: 0 });
  return { distance: c.distance, x: t.x, y: t.y, z: t.z };
});
const distance = async (page: Page) => (await camera(page)).distance;
const targetX = async (page: Page) => (await camera(page)).x;
const DEV = ws.projects.find((p) => p.startsWith('dev-squad/'))!;
// Quality Gate: the longest layer of dev-squad.
const LONGEST = 3;

async function selectInLayer(page: Page) {
  await pressUntil(page, 'PageDown', (s) => s.focusedLayer === 0);
  await pressUntil(page, 'PageDown', (s) => s.focusedLayer === LONGEST);
  await page.waitForTimeout(1500);
  const before = await distance(page);
  await pressUntil(page, 'ArrowRight', (s) => !!s.selected);
  await page.waitForTimeout(1500);
  return before;
}

test('selecting a node zooms in on it and the camera follows the next ones', async ({ page }) => {
  await openProject(page, DEV);
  const before = await selectInLayer(page);
  expect(await distance(page), 'closer after selecting').toBeLessThan(before * 0.8);
  const x0 = await targetX(page);
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(1500);
  expect(Math.abs((await targetX(page)) - x0), 'the camera moved along with the selection').toBeGreaterThan(5);
});

test('zoom is kept when moving to the next node of the same layer', async ({ page }) => {
  await openProject(page, DEV);
  await pressUntil(page, 'PageDown', (s) => s.focusedLayer === 0);
  await pressUntil(page, 'PageDown', (s) => s.focusedLayer === 1);
  await pressUntil(page, 'ArrowRight', (s) => !!s.selected);
  await page.waitForTimeout(1500); // inspector open, panels fitted
  for (let i = 0; i < 4; i++) await page.keyboard.press('+');
  await page.waitForTimeout(1500);
  const zoomed = await distance(page);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(1500);
  expect(Math.abs((await distance(page)) - zoomed), 'camera distance after selecting the neighbour').toBeLessThan(0.5);
});

test('coming back from a nested tower aims at the node that opened it', async ({ page }) => {
  await openProject(page, DEV);
  const layers = ws.towers[DEV].layers;
  const middle = (layers.length - 1) / 2;
  const index = layers
    .map((l, i) => ({ i, nested: l.nodes.find((n) => n.tower) }))
    .filter((c) => c.nested)
    .map((c) => c.i)
    .sort((a, b) => Math.abs(b - middle) - Math.abs(a - middle))[0];
  expect(index, 'dev-squad has a node with a nested tower').toBeDefined();
  const node = layers[index].nodes.find((n) => n.tower)!;
  await pressUntil(page, 'PageDown', (s) => s.focusedLayer === index);
  await page.evaluate((key) => (window as unknown as { __flowTower: { store: { getState(): { select(k: string): void } } } })
    .__flowTower.store.getState().select(key), node.key);
  await page.waitForTimeout(2500);
  const opened = await camera(page);
  await page.evaluate((id) => (window as unknown as { __flowTower: { store: { getState(): { enterTower(t: string): void } } } })
    .__flowTower.store.getState().enterTower(id), node.tower!);
  await page.waitForTimeout(2500);
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(2500);
  const back = await camera(page);
  expect(Math.abs(back.x - opened.x), 'target x after coming back').toBeLessThan(0.5);
  expect(Math.abs(back.y - opened.y), 'target y after coming back').toBeLessThan(0.5);
  expect(Math.abs(back.z - opened.z), 'target z after coming back').toBeLessThan(0.5);
  expect((await state(page)).selected, 'the node that opened the tower is selected').toBe(node.key);
});
