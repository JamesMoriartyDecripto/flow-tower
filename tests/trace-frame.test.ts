import { beforeAll, describe, expect, it, vi } from 'vitest';

let touchesPanels: typeof import('../src/app/trace/useTraceFrame').touchesPanels;

beforeAll(async () => {
  vi.stubGlobal('location', { search: '' }); // the store reads URL parameters at import
  ({ touchesPanels } = await import('../src/app/trace/useTraceFrame'));
});

const SELECTOR = '.trace-detail, .trace-time';

function element(matchesPanel: boolean, holdsPanel: boolean) {
  return {
    matches: (s: string) => matchesPanel && s === SELECTOR,
    querySelector: (s: string) => (holdsPanel && s === SELECTOR ? {} : null),
  };
}

describe('touchesPanels', () => {
  it('is true for a node that is a panel', () => {
    expect(touchesPanels([element(true, false)], SELECTOR)).toBe(true);
  });

  it('is true for a node that holds a panel', () => {
    expect(touchesPanels([element(false, true)], SELECTOR)).toBe(true);
  });

  it('is false for nodes with neither a panel nor a panel inside', () => {
    expect(touchesPanels([element(false, false)], SELECTOR)).toBe(false);
  });

  it('is false for a text node, which has no matches or querySelector', () => {
    const text = { nodeType: 3 } as unknown as Node;
    expect(touchesPanels([text], SELECTOR)).toBe(false);
    expect(touchesPanels([text, element(true, false)], SELECTOR)).toBe(true);
  });
});
