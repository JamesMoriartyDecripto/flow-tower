import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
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

  it('counts a date followed by a note', { timeout: 20000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'cards-'));
    writeFileSync(join(dir, 'N.md'), '- a (read 2026-01-10; secondary source)\n');
    expect(staleCards(dir, '2026-12-05', 90).stale).toEqual([{ card: 'N', oldest: '2026-01-10', ageDays: 329 }]);
  });

  it('throws on a bad today or days', { timeout: 20000 }, () => {
    const dir = makeDir();
    expect(() => staleCards(dir, '2026-13-01', 90)).toThrow('2026-13-01');
    expect(() => staleCards(dir, '2026-12-05', -1)).toThrow('-1');
  });

  it('exits 1 when an option has no value', { timeout: 20000 }, () => {
    const r = spawnSync(process.execPath, ['examples/devops-studio/scripts/stale-cards.mjs', '--today'], { timeout: 15000 });
    expect(r.status).toBe(1);
  });

  it('finds the real cards fresh and dated', { timeout: 20000 }, () => {
    const r = staleCards('examples/devops-studio/cards', '2026-12-05', 90);
    expect(r.stale).toEqual([]);
    expect(r.undated).toEqual([]);
  });
});
