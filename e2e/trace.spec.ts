import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { mockTraces } from './trace-data.ts';

/** The Trace (#525) workspaces, driven by roles and labels. Each test records one invented job. */

const PAGE = '/?tower=team-hub&quality=eco';
const workspaces = (page: Page) => page.getByRole('navigation', { name: 'Workspaces' });
const trace = (page: Page) => page.locator('main.trace');

type FlowTowerWindow = {
  __flowTower: {
    store: { getState(): { workspace: unknown; stack: unknown[]; openPath(path: string[]): void } };
  };
};

/** Puts the tower of the library id on screen, the way a person picks it. */
async function openTower(page: Page, id: string) {
  await page.waitForFunction(() => {
    const state = (window as unknown as Partial<FlowTowerWindow>).__flowTower?.store.getState();
    return Boolean(state?.workspace && state.stack.length > 0);
  });
  await page.evaluate((path) => {
    const store = (window as unknown as FlowTowerWindow).__flowTower.store;
    store.getState().openPath([path]);
  }, id);
}

/** Opens the page on the Trace workspace, with one invented job recorded. */
async function openTrace(page: Page) {
  await mockTraces(page, { jobs: 1 });
  await page.goto(PAGE);
  await workspaces(page).getByRole('button', { name: 'Trace', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Time bar' })).toBeVisible();
}

async function expectNothingWiderThanWindow(page: Page, width: number) {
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

async function startReplay(page: Page) {
  await page.getByRole('button', { name: 'Replay', exact: true }).click();
}

test('the replay feed names the running agent and its rows grow as the job replays', async ({ page }) => {
  await openTrace(page);
  const feed = page.getByRole('region', { name: 'Replay feed' });
  await page.getByRole('combobox', { name: 'Speed' }).selectOption('0.25');
  await startReplay(page);
  await expect(feed.locator('.feed-now')).toContainText('architect');
  await expect.poll(() => feed.locator('.feed-row').count()).toBeGreaterThan(0);
  const first = await feed.locator('.feed-row').count();
  await expect.poll(() => feed.locator('.feed-row').count()).toBeGreaterThan(first);
});

test('the Errors filter leaves only error rows, and the job has at least one', async ({ page }) => {
  await openTrace(page);
  const feed = page.getByRole('region', { name: 'Replay feed' });
  await page.getByRole('button', { name: 'Errors', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Errors', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => feed.locator('.feed-row').count()).toBeGreaterThan(0);
  const tones = await feed.locator('.feed-row').evaluateAll((rows) => rows.map((r) => r.className));
  expect(tones.every((c) => c.includes('error'))).toBe(true);
});

test('clicking an error stops the replay and shows what went wrong in the details', async ({ page }) => {
  await openTrace(page);
  const feed = page.getByRole('region', { name: 'Replay feed' });
  await startReplay(page);
  await feed.locator('.feed-row.error').first().click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Replay/ })).toBeVisible();
  await expect(page.getByText(/Did not finish|This call/).first()).toBeVisible();
});

test('with Stop at errors on at the highest speed, the replay stops before the end of the job', async ({ page }) => {
  await openTrace(page);
  const stop = page.getByRole('button', { name: 'Stop at errors', exact: true });
  await stop.click();
  await expect(stop).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('combobox', { name: 'Speed' }).selectOption('4');
  await startReplay(page);
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole('button', { name: /^Replay/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Replay feed' })).not.toContainText('fix: round cart lines');
});

test.describe('the trace fits the window with the feed open', () => {
  for (const [width, height] of [
    [1366, 768],
    [800, 600],
  ] as const) {
    test(`nothing is wider than ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openTrace(page);
      if (width === 800) await page.getByRole('button', { name: 'Show the feed', exact: true }).click();
      await expect(page.getByRole('region', { name: 'Replay feed' })).toBeVisible();
      await expectNothingWiderThanWindow(page, width);
    });
  }
});

test('a horizontal wheel slides the lanes and keeps the event button in place', async ({ page }) => {
  await openTrace(page);
  await page.locator('.lanes').hover();
  await page.mouse.wheel(0, -400);
  const button = page.locator('.ev').first();
  await expect(button).toBeVisible();
  const handle = await button.elementHandle();
  const before = (await button.boundingBox())!;
  const clip = (await page.locator('.clip').first().boundingBox())!;
  await page.mouse.wheel(120, 0);
  await expect
    .poll(async () => Math.abs((await button.boundingBox())!.x - before.x + 0.15 * clip.width))
    .toBeLessThanOrEqual(3);
  expect(await handle!.evaluate((el) => el.isConnected)).toBe(true);
});

test('with no records there are no Trace and Analysis tabs', async ({ page }) => {
  await mockTraces(page, { jobs: 0 });
  const listed = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/traces');
  await page.goto(PAGE);
  await listed;
  await expect(page.locator('.towerinfo')).toBeVisible();
  await expect(workspaces(page)).toHaveCount(0);
});

test('Trace opens from its tab with the job title and the time bar, and Tower brings the classic view back', async ({ page }) => {
  await openTrace(page);
  await expect(page.getByRole('heading', { name: 'Cart totals' })).toBeVisible();

  await workspaces(page).getByRole('button', { name: 'Tower', exact: true }).click();
  await expect(trace(page)).toHaveCount(0);
  await expect(page.locator('canvas').first()).toBeVisible();
});

test('a click on an event shows its cost and its raw prompt, and Escape closes it', async ({ page }) => {
  await openTrace(page);
  await page.getByRole('button', { name: /^developer, developer,/ }).first().click();

  const cost = page
    .locator('dl.figures div')
    .filter({ has: page.locator('dt', { hasText: /^Cost$/ }) })
    .locator('dd');
  await expect(cost).toContainText('0.42');

  await page.getByText(/^prompt · \d+ bytes$/).click();
  await expect(page.getByText('Add a cart total that rounds each line to cents before summing.')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Cart totals' })).toBeVisible();
  await expect(cost).toHaveCount(0);
});

test('the next run shows its own prompt, not the one before', async ({ page }) => {
  await openTrace(page);
  await page.getByRole('button', { name: /^developer, developer,/ }).first().click();
  await page.getByText(/^prompt · \d+ bytes$/).click();
  await expect(page.getByText('Add a cart total that rounds each line to cents before summing.')).toBeVisible();

  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Did not finish: timeout')).toBeVisible();
  await page.getByText(/^prompt · \d+ bytes$/).click();
  await expect(page.getByText('Fix the cart test that times out on an empty basket.')).toBeVisible();
  await expect(page.getByText('Add a cart total that rounds each line to cents before summing.')).toHaveCount(0);
});

test('a reload of the workspace keeps the Trace tab open', async ({ page }) => {
  await openTrace(page);
  await page.waitForFunction(() => (window as unknown as { __flowTower?: unknown }).__flowTower !== undefined);
  await page.evaluate(() => {
    const s = (window as unknown as { __flowTower: { store: { getState(): { workspace: unknown; setWorkspace(w: unknown): void } } } }).__flowTower.store.getState();
    s.setWorkspace(structuredClone(s.workspace));
  });
  await expect(page.getByRole('region', { name: 'Time bar' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cart totals' })).toBeVisible();
});

test('Next problem opens the run that did not finish', async ({ page }) => {
  await openTrace(page);
  await page.getByRole('button', { name: /^Next problem/ }).click();
  await expect(page.getByText('Did not finish: timeout')).toBeVisible();
});

test('a job of another tower gives the empty panel with this tower, and no time bar', async ({ page }) => {
  await mockTraces(page, { jobs: 1, tower: 'Other Tower' });
  await page.goto(PAGE);
  await workspaces(page).getByRole('button', { name: 'Trace', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nothing recorded for Team Hub yet' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Time bar' })).toHaveCount(0);
});

test('a job of this tower in another project gives the panel with a button that opens the job', async ({ page }) => {
  await mockTraces(page, { jobs: 1, repos: { 'team-hub/team-hub.tower.yaml': 'elsewhere' } });
  await page.goto(PAGE);
  await workspaces(page).getByRole('button', { name: 'Trace', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nothing recorded for Team Hub in this project yet' })).toBeVisible();
  await page.getByRole('button', { name: 'demo-shop #42' }).click();
  await expect(page.getByRole('heading', { name: 'Cart totals' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Time bar' })).toBeVisible();
});

test('opening another tower with a job open shows the empty panel in Trace', async ({ page }) => {
  await openTrace(page);
  await openTower(page, 'voice-commands/voice-commands.tower.yaml');
  await workspaces(page).getByRole('button', { name: 'Trace', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nothing recorded for Voice Commands yet' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Time bar' })).toHaveCount(0);
});

test('Analysis shows the cost card, and narrowing the range changes the count of events', async ({ page }) => {
  await openTrace(page);
  await workspaces(page).getByRole('button', { name: 'Analysis', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cost', exact: true })).toBeVisible();

  const count = page.getByText(/^\d+ of \d+ events?$/);
  const before = await count.textContent();
  await page.getByRole('button', { name: 'End of the visible range' }).focus();
  for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowLeft');
  await expect(count).not.toHaveText(before ?? '');
});

test('Save without prompts downloads a .tower file that opens without prompts', async ({ page }) => {
  await openTrace(page);
  await page.getByRole('button', { name: 'Share', exact: true }).click();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save without prompts' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.tower$/);

  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Open a file' }).click();
  await (await chooser).setFiles(await file.path());
  await expect(page.getByText(/^Saved \d+ \w+/)).toBeVisible();

  await page.getByRole('button', { name: /^developer, developer,/ }).first().click();
  await expect(page.getByText(/^prompt · \d+ bytes$/)).toHaveCount(0);
});

test('a saved file of another tower opened from Share ends in Trace with that tower open', async ({ page }) => {
  await mockTraces(page, { jobs: 1, tower: 'Voice Commands' });
  await page.goto(PAGE);
  await openTower(page, 'voice-commands/voice-commands.tower.yaml');
  await workspaces(page).getByRole('button', { name: 'Trace', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Time bar' })).toBeVisible();

  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save without prompts' }).click();
  const file = await download;

  await openTower(page, 'team-hub/team-hub.tower.yaml');
  await workspaces(page).getByRole('button', { name: 'Trace', exact: true }).click();
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Open a file' }).click();
  await (await chooser).setFiles(await file.path());
  await expect(page.getByRole('heading', { name: 'Cart totals' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Time bar' })).toBeVisible();
  await expect(page.getByRole('banner')).toContainText('Voice Commands');
});

test('Z hides both frames and brings them back', async ({ page }) => {
  await openTrace(page);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('z');
  await expect(page.getByRole('button', { name: 'Show the details' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show the time bar' })).toBeVisible();

  await page.keyboard.press('z');
  await expect(page.getByRole('button', { name: 'Shrink the details' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Shrink the time bar' })).toBeVisible();
});

test('on a phone-sized window nothing in the trace is wider than the window', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openTrace(page);
  await page.getByRole('button', { name: 'Show the details' }).click();
  await expect(page.getByRole('heading', { name: 'Cart totals' })).toBeVisible();
  await expectNothingWiderThanWindow(page, 390);

  await workspaces(page).getByRole('button', { name: 'Analysis', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cost', exact: true })).toBeVisible();
  await expectNothingWiderThanWindow(page, 390);
});

/** Opens the Analysis tab of the trace on screen. */
async function openAnalysis(page: Page) {
  await openTrace(page);
  await workspaces(page).getByRole('button', { name: 'Analysis', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Analysis' })).toBeVisible();
}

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
  await expect(page.locator('p.answer')).toHaveText(/^(Yes|Not yet|No|Not recorded)$/);
});

test('a click on a point of what went wrong selects its events in the time bar', async ({ page }) => {
  await openAnalysis(page);
  await page.locator('h3:text-is("Went wrong") + ul button.row').first().click();
  await expect(page.getByRole('region', { name: 'Time bar' })).toContainText(/picked events/);
});

test('the sections of Analysis are closed at first, and the Cost jump button opens Cost', async ({ page }) => {
  await openAnalysis(page);
  const cost = page.locator('details').filter({ has: page.locator('summary', { hasText: /^Cost$/ }) });
  await expect(page.locator('details').first()).not.toHaveAttribute('open');
  await expect(cost).not.toHaveAttribute('open');

  await page.getByRole('button', { name: 'Cost', exact: true }).click();
  await expect(cost).toHaveAttribute('open', '');
  await expect(cost.getByRole('heading', { name: 'Cost', exact: true })).toBeVisible();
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

/** The value of the "Start of the replay" slider, as a number. */
async function head(page: Page): Promise<number> {
  return Number(await page.getByRole('slider', { name: 'Start of the replay' }).getAttribute('aria-valuenow'));
}

test('hovering an event shows the tooltip with the name of its phase first', async ({ page }) => {
  await openTrace(page);
  await page.getByRole('button', { name: /^developer, developer,/ }).first().hover();
  const tip = page.getByRole('tooltip');
  await expect(tip).toBeVisible();
  const phases = await page.locator('.ph').allTextContents();
  const [first] = (await tip.innerText()).split('\n');
  expect(phases).toContain(first);
});

test('a phase opens on click, and a drag of the visible range after it opens no other phase', async ({ page }) => {
  await openTrace(page);
  const phase = page.locator('.overview .ph').first();
  const name = (await phase.textContent())!;
  await phase.hover();
  const tip = page.getByRole('tooltip');
  await expect(tip).toBeVisible();
  const lines = (await tip.innerText()).split('\n');
  expect(lines[0]).toBe(name);
  expect(lines[2]).toMatch(/^\d+ runs? · /);

  await phase.click();
  await expect(page.getByRole('button', { name: 'Replay phase', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();

  const win = page.locator('.overview .win');
  const left = await win.evaluate((el) => (el as HTMLElement).style.left);
  const box = (await win.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => win.evaluate((el) => (el as HTMLElement).style.left)).not.toBe(left);
  await expect(page.getByRole('button', { name: 'Replay phase', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Time bar' })).toBeVisible();
});

test('releasing a window press outside the strip does not drag the range when the mouse returns', async ({ page }) => {
  await openTrace(page);
  await page.locator('.overview .ph').first().click();
  const win = page.locator('.overview .win');
  const left = await win.evaluate((el) => (el as HTMLElement).style.left);
  const box = (await win.boundingBox())!;
  const track = (await page.locator('.overview-track').boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx, track.y + track.height + 40, { steps: 5 });
  await page.mouse.up();
  await page.mouse.move(cx + 40, cy, { steps: 10 });
  expect(await win.evaluate((el) => (el as HTMLElement).style.left)).toBe(left);
});

test('replaying an event starts at its left edge and stops at its right edge', async ({ page }) => {
  await openTrace(page);
  const event = page.getByRole('button', { name: /^developer, developer,/ }).first();
  await event.click();
  const replay = page.getByRole('button', { name: 'Replay event', exact: true });
  await expect(replay).toBeVisible();
  const slider = page.getByRole('slider', { name: 'Start of the replay' });
  const left = (await event.boundingBox())!;
  const at = (await slider.boundingBox())!;
  expect(Math.abs(at.x + at.width / 2 - left.x)).toBeLessThanOrEqual(3);

  await page.getByRole('combobox', { name: 'Speed' }).selectOption('4');
  await replay.click();
  await expect(page.getByRole('button', { name: 'Replay event', exact: true })).toBeVisible();
  const right = (await event.boundingBox())!;
  await expect
    .poll(async () => {
      const end = (await slider.boundingBox())!;
      return Math.abs(end.x + end.width / 2 - (right.x + right.width));
    })
    .toBeLessThanOrEqual(3);
});

test('replaying a phase at the highest speed stops at the end of the visible range', async ({ page }) => {
  await openTrace(page);
  await page.getByRole('button', { name: /^Build/ }).first().click();
  await expect(page.getByRole('button', { name: 'Replay phase', exact: true })).toBeVisible();

  await page.getByRole('combobox', { name: 'Speed' }).selectOption('4');
  await page.getByRole('button', { name: 'Replay phase', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Replay phase', exact: true })).toBeVisible();
  const clip = (await page.locator('.clip').first().boundingBox())!;
  const slider = page.getByRole('slider', { name: 'Start of the replay' });
  await expect
    .poll(async () => {
      const middle = (await slider.boundingBox())!;
      return Math.abs(middle.x + middle.width / 2 - (clip.x + clip.width));
    })
    .toBeLessThanOrEqual(3);
});

test('a drag of the slider on the ruler moves the start, and a replay never goes back from it', async ({ page }) => {
  await openTrace(page);
  const handle = (await page.getByRole('slider', { name: 'Start of the replay' }).boundingBox())!;
  const clip = (await page.locator('.clip').first().boundingBox())!;
  const y = handle.y + handle.height / 2;
  const before = await head(page);
  await page.mouse.move(handle.x + handle.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(clip.x + clip.width / 2, y, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => head(page)).not.toBe(before);

  const start = await head(page);
  await page.getByRole('button', { name: /^Replay/ }).click();
  for (let i = 0; i < 3; i++) {
    expect(await head(page)).toBeGreaterThanOrEqual(start);
  }
});

test('the arrow keys and Home move the start from the focused slider', async ({ page }) => {
  await openTrace(page);
  await page.getByRole('slider', { name: 'Start of the replay' }).focus();
  const before = await head(page);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => head(page)).toBeGreaterThan(before);
  await page.keyboard.press('Home');
  await expect.poll(() => head(page)).toBe(0);
});
