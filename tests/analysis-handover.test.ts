import { describe, expect, it, vi } from 'vitest';
import type { AnalysisView } from '../src/core/analysis-query.ts';
import type { TraceJob } from '../src/core/trace.ts';
import { isFrom, openWithJob, JOB, READY } from '../src/app/trace/print/handover.ts';

const ORIGIN = 'https://tower.test';
const view: AnalysisView = { source: 'job-1', project: null, job: null, range: [0, 1], hidden: [], query: '' };
const job = { id: 'job-1', source: 'job-1', phases: [] } as TraceJob;

describe('isFrom', () => {
  const tab = { name: 'print tab' };
  const message = (over: Partial<{ source: unknown; origin: string; data: unknown }>) => ({
    source: tab,
    origin: ORIGIN,
    data: { type: READY },
    ...over,
  });

  it('accepts a message of the right type from the right sender and origin', () => {
    expect(isFrom(message({}), tab, ORIGIN, READY)).toBe(true);
  });

  it('refuses a message from another sender', () => {
    expect(isFrom(message({ source: { name: 'other tab' } }), tab, ORIGIN, READY)).toBe(false);
  });

  it('refuses a message from another origin', () => {
    expect(isFrom(message({ origin: 'https://evil.test' }), tab, ORIGIN, READY)).toBe(false);
  });

  it('refuses a message of another type', () => {
    expect(isFrom(message({ data: { type: JOB } }), tab, ORIGIN, READY)).toBe(false);
    expect(isFrom(message({ data: 'flow-tower:analysis-ready' }), tab, ORIGIN, READY)).toBe(false);
  });
});

describe('openWithJob', () => {
  function fakeWindow(blocked = false) {
    const listeners = new Set<(event: MessageEvent) => void>();
    const tab = { postMessage: vi.fn() };
    vi.stubGlobal('window', {
      open: vi.fn(() => (blocked ? null : tab)),
      addEventListener: (_: string, listener: (event: MessageEvent) => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: (event: MessageEvent) => void) => listeners.delete(listener),
    });
    vi.stubGlobal('location', { origin: ORIGIN });
    const deliver = (event: { source: unknown; origin: string; data: unknown }) =>
      listeners.forEach((l) => l(event as unknown as MessageEvent));
    return { tab, deliver, listeners };
  }

  it('sends the job once, and only to the tab it opened, when that tab says it is ready', () => {
    const { tab, deliver, listeners } = fakeWindow();
    expect(openWithJob(job, [], view)).toBe(true);
    expect(window.open).toHaveBeenCalledWith('/?analysis=file&print=1', '_blank');
    const ready = { source: tab, origin: ORIGIN, data: { type: READY } };
    deliver({ ...ready, source: { other: true } });
    expect(tab.postMessage).not.toHaveBeenCalled();
    deliver(ready);
    deliver(ready);
    expect(tab.postMessage).toHaveBeenCalledTimes(1);
    expect(tab.postMessage).toHaveBeenCalledWith({ type: JOB, job, jobs: [], view }, ORIGIN);
    expect(listeners.size).toBe(0);
    vi.unstubAllGlobals();
  });

  it('gives false when the browser blocks the new tab, and listens to nothing', () => {
    const { listeners } = fakeWindow(true);
    expect(openWithJob(job, [], view)).toBe(false);
    expect(listeners.size).toBe(0);
    vi.unstubAllGlobals();
  });
});
