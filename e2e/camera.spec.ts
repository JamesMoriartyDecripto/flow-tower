import type { Page } from '@playwright/test';
import { expect, openProject, pressUntil, state, test, ws } from './fixtures.ts';

/** Camera distance and target through react-three-fiber's live state (CameraControls is the default controls). */
const camera = (page: Page) => page.evaluate(() => {
  const c = (window as unknown as { __flowTower: { three: { get(): { controls: { distance: number; getTarget(v: object): { x: number; y: number; z: number } } } } } })
    .__flowTower.three.get().controls;
  const t = c.getTarget({ x: 0, y: 0, z: 0 });
  return { distance: c.distance, x: t.x, y: t.y, z: t.z };
});

type Vec = { x: number; y: number; z: number; distanceTo(v: Vec): number };

const goalDistance = (page: Page) => page.evaluate(() => {
  const { camera, controls } = (window as unknown as { __flowTower: { three: { get(): { camera: { position: { clone(): Vec } }; controls: { getPosition(out: Vec, enableTransition: boolean): Vec; getTarget(out: Vec, enableTransition: boolean): Vec } } } } })
    .__flowTower.three.get();
  const position = controls.getPosition(camera.position.clone(), true);
  const target = controls.getTarget(camera.position.clone(), true);
  return position.distanceTo(target);
});

const goalTarget = (page: Page) => page.evaluate(() => {
  const { camera, controls } = (window as unknown as { __flowTower: { three: { get(): { camera: { position: { clone(): Vec } }; controls: { getTarget(out: Vec, enableTransition: boolean): Vec } } } } })
    .__flowTower.three.get();
  const target = controls.getTarget(camera.position.clone(), true);
  return { x: target.x, z: target.z };
});

/**
 * Waits until the camera has stopped gliding (three reads 250 ms apart agree on distance and target) and returns it.
 * The camera eases for well over a second after a key, so a fixed wait can read it mid-glide.
 */
async function settledCamera(page: Page) {
  const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs);
  let last = await camera(page);
  await expect
    .poll(async () => {
      const reads: Awaited<ReturnType<typeof camera>>[] = [];
      for (let i = 0; i < 3; i++) {
        if (i > 0) await page.waitForTimeout(250);
        reads.push(await camera(page));
      }
      last = reads[2];
      return Math.max(
        spread(reads.map((r) => r.distance)),
        spread(reads.map((r) => r.x)),
        spread(reads.map((r) => r.y)),
        spread(reads.map((r) => r.z)),
      );
    })
    .toBeLessThan(0.02);
  return last;
}

const DEV = ws.projects.find((p) => p.startsWith('dev-squad/'))!;
// Quality Gate: the longest layer of dev-squad.
const LONGEST = 3;

async function selectInLayer(page: Page) {
  await pressUntil(page, 'PageDown', (s) => s.focusedLayer === 0);
  await pressUntil(page, 'PageDown', (s) => s.focusedLayer === LONGEST);
  const before = (await settledCamera(page)).distance;
  await pressUntil(page, 'ArrowRight', (s) => !!s.selected);
  return before;
}

test('selecting a node zooms in on it and the camera follows the next ones', async ({ page }) => {
  await openProject(page, DEV);
  const before = await selectInLayer(page);
  await expect
    .poll(async () => (await settledCamera(page)).distance, { message: 'closer after selecting' })
    .toBeLessThan(before * 0.8);
  const x0 = (await settledCamera(page)).x;
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await expect
    .poll(async () => Math.abs((await settledCamera(page)).x - x0), { message: 'the camera moved along with the selection' })
    .toBeGreaterThan(5);
});

test('zoom is kept when moving to the next node of the same layer', async ({ page }) => {
  await openProject(page, DEV);
  await pressUntil(page, 'PageDown', (s) => s.focusedLayer === 0);
  await pressUntil(page, 'PageDown', (s) => s.focusedLayer === 1);
  const beforeSelect = await goalDistance(page);
  await pressUntil(page, 'ArrowRight', (s) => !!s.selected);
  await expect
    .poll(() => goalDistance(page), { message: 'goal after selecting' })
    .not.toBe(beforeSelect);
  const unzoomed = await goalDistance(page);
  for (let i = 0; i < 4; i++) await page.keyboard.press('+');
  await expect
    .poll(() => goalDistance(page), { message: 'closer after zooming in' })
    .toBeLessThan(unzoomed * 0.6);
  const zoomed = await goalDistance(page);
  const first = (await state(page)).selected;
  const aimedAt = await goalTarget(page);
  await pressUntil(page, 'ArrowRight', (s) => s.selected !== first);
  await expect
    .poll(async () => {
      const t = await goalTarget(page);
      return t.x !== aimedAt.x || t.z !== aimedAt.z;
    }, { message: 'camera aimed at the neighbour' })
    .toBe(true);
  expect(Math.abs((await goalDistance(page)) - zoomed), 'camera distance after selecting the neighbour').toBeLessThan(0.5);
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
  const unselected = await settledCamera(page);
  await page.evaluate((key) => (window as unknown as { __flowTower: { store: { getState(): { select(k: string): void } } } })
    .__flowTower.store.getState().select(key), node.key);
  await expect
    .poll(async () => (await settledCamera(page)).distance, { message: 'closer after selecting' })
    .toBeLessThan(unselected.distance * 0.8);
  const opened = await settledCamera(page);
  await page.evaluate((id) => (window as unknown as { __flowTower: { store: { getState(): { enterTower(t: string): void } } } })
    .__flowTower.store.getState().enterTower(id), node.tower!);
  await page.waitForTimeout(2500);
  await pressUntil(page, 'Backspace', (s) => s.selected === node.key);
  const back = await settledCamera(page);
  expect(Math.abs(back.x - opened.x), 'target x after coming back').toBeLessThan(0.5);
  expect(Math.abs(back.y - opened.y), 'target y after coming back').toBeLessThan(0.5);
  expect(Math.abs(back.z - opened.z), 'target z after coming back').toBeLessThan(0.5);
  expect((await state(page)).selected, 'the node that opened the tower is selected').toBe(node.key);
});
