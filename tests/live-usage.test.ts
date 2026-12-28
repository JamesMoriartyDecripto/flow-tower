import { beforeAll, describe, expect, it, vi } from 'vitest';

// The store reads location when it loads, so stub it before live.ts is imported.
vi.stubGlobal('location', { search: '' });
let formatUsage: typeof import('../src/app/live.ts').formatUsage;
beforeAll(async () => {
  ({ formatUsage } = await import('../src/app/live.ts'));
});

describe('formatUsage', () => {
  it('shows only tokens and calls when there is no cost', () => {
    expect(formatUsage({ tokens: 12_300, cost: 0, calls: 2 })).toBe('12.3k tokens');
  });

  it('shows a sub-cent cost with 4 decimals', () => {
    expect(formatUsage({ tokens: 12_300, cost: 0.0042, calls: 2 })).toBe('12.3k tokens · $0.0042');
  });

  it('shows a cost under 0.1 with 4 decimals, so 0.05 reads "$0.0500"', () => {
    expect(formatUsage({ tokens: 12_300, cost: 0.05, calls: 2 })).toBe('12.3k tokens · $0.0500');
  });

  it('shows a cost of a dollar or more with 2 decimals and a thousands comma', () => {
    expect(formatUsage({ tokens: 12_300, cost: 1.05, calls: 2 })).toBe('12.3k tokens · $1.05');
  });
});
