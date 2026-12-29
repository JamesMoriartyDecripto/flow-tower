import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { roffManual } from '../scripts/gen-man.js';
import { manual } from '../bin/help.js';
import { cleanEnv } from './fixtures/clean-env';

const CLI = resolve('bin/flow-tower.js');
const MAN = resolve('man/flow-tower.1');
const root = mkdtempSync(join(tmpdir(), 'flow-tower-manual-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** Runs `help` from a fresh folder with stdin closed, so the output is a pipe as in a script. */
function helpPiped() {
  return spawnSync(process.execPath, [CLI, 'help'], {
    cwd: root, encoding: 'utf8', timeout: 20_000, input: '', env: cleanEnv({ FLOW_TOWER_HOME: join(root, 'home') }),
  });
}

describe('cli manual (#563): generated manual', () => {
  it('commits a man page that matches the table (regenerate with scripts/gen-man.js)', () => {
    expect(readFileSync(MAN, 'utf8')).toBe(roffManual());
  });

  it('prints the full plain-text manual for piped help, exit 0, with no escape sequences', { timeout: 30_000 }, () => {
    const r = helpPiped();
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(`${manual()}\n`);
    expect(r.stdout).not.toContain('\x1b[');
  });

  it('keeps the roff manual free of man warnings', { timeout: 30_000 }, () => {
    const probe = spawnSync('man', ['--version'], { encoding: 'utf8' });
    if (probe.error) return;
    const r = spawnSync('man', ['-l', '-E', 'UTF-8', MAN], { encoding: 'utf8', env: cleanEnv({ MANWIDTH: '80' }) });
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  });
});
