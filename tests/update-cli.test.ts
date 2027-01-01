import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { updateJson, updateReport } from '../src/cli/update.ts';
import { cleanEnv } from './fixtures/clean-env';

const CLI = resolve('bin/flow-tower.js');
const root = mkdtempSync(join(tmpdir(), 'flow-tower-update-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** Runs the CLI from a fresh folder with a fresh user folder, with no stdin to read. */
function flow(...args: string[]) {
  return spawnSync(process.execPath, [CLI, ...args], {
    cwd: root, encoding: 'utf8', timeout: 20_000, input: '', env: cleanEnv({ FLOW_TOWER_HOME: join(root, `home-${args.join('_').replace(/\W/g, '')}`) }),
  });
}

const RELEASE = { current: '1.0.0', latest: 'v1.1.0', url: 'https://example.test/releases/v1.1.0', newer: true };

/** A folder that looks like a project copy of flow-tower: a package.json beside node_modules. */
function projectCopy(): string {
  const project = join(root, 'my-app');
  mkdirSync(join(project, 'node_modules', 'flow-tower'), { recursive: true });
  writeFileSync(join(project, 'package.json'), '{}');
  return join(project, 'node_modules', 'flow-tower');
}

describe('flow-tower update: the report', () => {
  it('says up to date and exits 0 when the running version is the newest', () => {
    const r = updateReport({ current: '1.0.0', newer: false }, root);
    expect(r).toEqual({ exit: 0, lines: ['flow-tower 1.0.0 is up to date'] });
  });

  it('names the installed and new versions, the release page and the checkout command, and exits 3', () => {
    const checkout = join(root, 'checkout');
    mkdirSync(join(checkout, '.git'), { recursive: true });
    const r = updateReport(RELEASE, checkout);
    expect(r.exit).toBe(3);
    expect(r.lines).toEqual([
      'installed: 1.0.0',
      'new: v1.1.0',
      'release: https://example.test/releases/v1.1.0',
      `update: cd ${checkout} && git pull && npm install`,
    ]);
  });

  it('names the global reinstall for a global install', () => {
    const global = join(root, 'lib', 'node_modules', 'flow-tower');
    mkdirSync(global, { recursive: true });
    expect(updateReport(RELEASE, global).lines.at(-1)).toBe('update: npm install -g flow-tower@latest');
  });

  it('names npx for an npx copy, which has no command of its own', () => {
    const npx = join(root, '_npx', '123', 'node_modules', 'flow-tower');
    mkdirSync(npx, { recursive: true });
    expect(updateReport(RELEASE, npx).lines.at(-1)).toBe('update: npx flow-tower@latest');
  });

  it('names the project install for a copy inside a project', () => {
    expect(updateReport(RELEASE, projectCopy()).lines.at(-1)).toBe('update: npm install flow-tower@latest');
  });

  it('exits 2 with the network line when the check could not reach GitHub, never "up to date"', () => {
    expect(updateReport({ current: '1.0.0', newer: false, error: 'offline' }, root))
      .toEqual({ exit: 2, lines: ['could not reach GitHub: check the network and try again'] });
  });

  it('exits 2 with the answer line when GitHub did not answer, even with a newer cached release', () => {
    expect(updateReport({ ...RELEASE, error: 'unavailable' }, root))
      .toEqual({ exit: 2, lines: ['GitHub did not answer the request: try again later'] });
  });
});

describe('flow-tower update: --json', () => {
  it('prints the set fields and leaves out the absent ones', () => {
    expect(updateJson(RELEASE, projectCopy())).toEqual({
      current: '1.0.0',
      latest: 'v1.1.0',
      newer: true,
      url: 'https://example.test/releases/v1.1.0',
      command: 'npm install flow-tower@latest',
    });
  });

  it('carries the error and leaves out latest and url when the check failed', () => {
    expect(updateJson({ current: '1.0.0', newer: false, error: 'offline' }, projectCopy())).toEqual({
      current: '1.0.0', newer: false, command: 'npm install flow-tower@latest', error: 'offline',
    });
  });
});

describe('flow-tower version and update', () => {
  it('prints the same line as --version, exit 0', () => {
    const version = flow('--version');
    const named = flow('version');
    expect(version.status).toBe(0);
    expect(named.status).toBe(0);
    expect(named.stdout).toBe(version.stdout);
  });

  it('refuses --update with one line that names flow-tower update, exit 1', () => {
    const r = flow('--update');
    expect(r.status).toBe(1);
    expect(r.stderr).toBe('flow-tower: there is no --update: run "flow-tower update" to check for a newer release\n');
    expect(r.stdout).toBe('');
  });

  it('still takes the command value for squad init --check', () => {
    const repo = join(root, 'squad-repo');
    mkdirSync(repo, { recursive: true });
    spawnSync('git', ['init', '-q'], { cwd: repo });
    const r = flow('squad', 'init', repo, '--check', 'npm test');
    expect(r.stdout).toContain('check command: npm test');
  });
});
