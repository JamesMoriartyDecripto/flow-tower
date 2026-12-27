import type { Page } from '@playwright/test';
import { expect } from './fixtures.ts';
import { mockTraces } from './trace-data.ts';

export const PAGE = '/?tower=team-hub&quality=eco';
export const workspaces = (page: Page) => page.getByRole('navigation', { name: 'Workspaces' });
export const trace = (page: Page) => page.locator('main.trace');

type TowerShape = { layers: { id: string; nodes: { id: string }[] }[] };

export type FlowTowerWindow = {
  __flowTower: {
    store: {
      getState(): {
        workspace: { towers: Record<string, TowerShape> };
        stack: string[];
        selected: string | undefined;
        openPath(path: string[]): void;
      };
    };
  };
};

/** Puts the tower of the library id on screen, the way a person picks it. */
export async function openTower(page: Page, id: string) {
  await page.waitForFunction(() => {
    const state = (window as unknown as Partial<FlowTowerWindow>).__flowTower?.store.getState();
    return Boolean(state?.workspace && state.stack.length > 0);
  });
  await page.evaluate((path) => {
    const store = (window as unknown as FlowTowerWindow).__flowTower.store;
    store.getState().openPath([path]);
  }, id);
}

/** Opens the page on the Trace workspace, with one invented job recorded; `node` is the node its developer runs ran on. */
export async function openTrace(page: Page, node?: string) {
  await mockTraces(page, { jobs: 1, node });
  await page.goto(PAGE);
  await workspaces(page).getByRole('button', { name: 'Trace', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Time bar' })).toBeVisible();
}

export async function expectNothingWiderThanWindow(page: Page, width: number) {
  const rightmost = await trace(page)
    .locator('*')
    .evaluateAll((els) => {
      const main = document.querySelector('main.trace');
      return Math.max(
        ...els
          .filter((el) => {
            for (let p = el.parentElement; p && p !== main; p = p.parentElement) {
              if (getComputedStyle(p).overflowX !== 'visible') return false;
            }
            return true;
          })
          .map((el) => el.getBoundingClientRect().right),
      );
    });
  expect(rightmost, 'right edge of the widest element in the trace').toBeLessThanOrEqual(width);
}
