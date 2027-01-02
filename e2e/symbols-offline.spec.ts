import { expect, openProject, test, ws } from './fixtures.ts';

for (const prefix of ['model-benchmark/', 'physics-notes/']) {
  test(`symbols: a ${prefix} tower draws its symbols without a request off 127.0.0.1`, async ({ page }) => {
    const ID = ws.projects.find((p) => p.startsWith(prefix))!;
    const external: string[] = [];
    await page.context().route('**/*', (route) => {
      const url = route.request().url();
      if (new URL(url).hostname === '127.0.0.1') return route.fallback();
      external.push(url);
      return route.abort();
    });
    const fallback = page.waitForResponse((r) => r.url().includes('dejavu-mono'));
    await openProject(page, ID);
    await fallback;
    await page.waitForTimeout(1000);
    expect(external).toEqual([]);
  });
}
