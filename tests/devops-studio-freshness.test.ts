import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { staleCards } from '../examples/devops-studio/scripts/stale-cards.mjs';

function makeDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'cards-'));
  writeFileSync(join(dir, 'A.md'), '## Sources\n- a (read 2026-01-10)\n- b (read 2026-12-01)\n');
  writeFileSync(join(dir, 'B.md'), '## Sources\n- c (read 2026-11-20)\n');
  writeFileSync(join(dir, 'C.md'), '## Sources\n- d (read release notes)\n- e (read YYYY-MM-DD)\n');
  writeFileSync(join(dir, 'README.md'), '- x (read 2020-01-01)\n');
  return dir;
}

describe('staleCards', () => {
  it('lists old cards and undated ones', { timeout: 20000 }, () => {
    const r = staleCards(makeDir(), '2026-12-05', 90);
    expect(r.stale).toEqual([{ card: 'A', oldest: '2026-01-10', ageDays: 329 }]);
    expect(r.undated).toEqual(['C']);
  });

  it('finds nothing stale with a longer window', { timeout: 20000 }, () => {
    expect(staleCards(makeDir(), '2026-12-05', 400).stale).toEqual([]);
  });

  it('finds the real cards fresh and dated', { timeout: 20000 }, () => {
    const r = staleCards('examples/devops-studio/cards', '2026-12-05', 90);
    expect(r.stale).toEqual([]);
    expect(r.undated).toEqual([]);
  });
});
