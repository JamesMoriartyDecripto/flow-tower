import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { STARTER } from '../bin/starter.js';
import { cleanEnv } from './fixtures/clean-env';

const CLI = resolve('bin/flow-tower.js');
const TOWER = STARTER;

const root = mkdtempSync(join(tmpdir(), 'flow-tower-names-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** A fresh user folder and working folder per case, so no test sees another's library or cwd. */
function sandbox(name: string, library: string[] = []) {
  const dir = join(root, name);
  const home = join(dir, 'home');
  const cwd = join(dir, 'elsewhere');
  mkdirSync(home, { recursive: true });
  mkdirSync(cwd, { recursive: true });
  writeFileSync(join(home, 'config.json'), JSON.stringify({ library }));
  const flow = (...args: string[]) =>
    spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', timeout: 20_000, env: cleanEnv({ FLOW_TOWER_HOME: home }) });
  return { home, cwd, flow };
}

/** A library folder holding one tower file, returned as the folder path. */
function towerFolder(parent: string, folder: string, file = 'main.tower.yaml') {
  const dir = join(parent, folder);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, file), TOWER);
  return dir;
}

describe('cli tower names (#562): resolution from another folder', () => {
  it('validates an example by its copy --list name from any folder', { timeout: 30_000 }, () => {
    const { flow } = sandbox('example-name');
    const r = flow('validate', 'dev-squad', '--json');
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).projects).toEqual(['dev-squad.tower.yaml']);
  });

  it('matches a starter by its final component and by its full copy --list path', { timeout: 30_000 }, () => {
    const { flow } = sandbox('starter-name');
    expect(flow('validate', 'rag-bot').status).toBe(0);
    expect(flow('validate', 'starters/rag-bot').status).toBe(0);
  });

  it('matches names case-insensitively', { timeout: 30_000 }, () => {
    const { flow } = sandbox('case-name');
    expect(flow('validate', 'DEV-Squad').status).toBe(0);
  });

  it('resolves a library folder by its folder name and a tower file by its name without .tower.yaml', { timeout: 30_000 }, () => {
    const lib = join(root, 'library-names', 'towers');
    const folder = towerFolder(lib, 'my-folder');
    const file = join(lib, 'solo.tower.yaml');
    writeFileSync(file, TOWER);
    const { flow } = sandbox('library-names', [folder, file]);
    expect(flow('validate', 'my-folder').status).toBe(0);
    expect(flow('validate', 'solo').status).toBe(0);
  });

  it('does not search inside a library folder for a nested tower', { timeout: 30_000 }, () => {
    const lib = join(root, 'no-recursion', 'towers');
    towerFolder(join(lib, 'outer'), 'deep');
    const { flow } = sandbox('no-recursion', [join(lib, 'outer')]);
    const r = flow('validate', 'deep');
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/not found: .*deep\n/);
  });
});

describe('cli tower names (#562): precedence', () => {
  it('lets an existing path win over an example of the same name', { timeout: 30_000 }, () => {
    const { cwd, flow } = sandbox('path-wins');
    towerFolder(cwd, 'dev-squad', 'local.tower.yaml');
    const r = flow('validate', 'dev-squad', '--json');
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).projects).toEqual(['local.tower.yaml']);
  });

  it('lets a library entry win over an example of the same name', { timeout: 30_000 }, () => {
    const lib = join(root, 'library-first', 'towers');
    const folder = towerFolder(lib, 'dev-squad', 'mine.tower.yaml');
    const { flow } = sandbox('library-first', [folder]);
    const r = flow('validate', 'dev-squad', '--json');
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).projects).toEqual(['mine.tower.yaml']);
  });
});

describe('cli tower names (#562): ambiguity and errors', () => {
  it('reports two library folders with the same name and exits 1', { timeout: 30_000 }, () => {
    const a = towerFolder(join(root, 'ambiguous', 'a'), 'shared');
    const b = towerFolder(join(root, 'ambiguous', 'b'), 'shared');
    const { flow } = sandbox('ambiguous', [a, b]);
    const r = flow('validate', 'shared');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`ambiguous name "shared" matches ${a}, ${b}`);
  });

  it('counts one library entry listed twice as one match', { timeout: 30_000 }, () => {
    const folder = towerFolder(join(root, 'dedupe'), 'twice');
    const { flow } = sandbox('dedupe', [folder, folder]);
    expect(flow('validate', 'twice').status).toBe(0);
  });

  it('prints the not found line and both list hints for an unknown name, and exits 1', { timeout: 30_000 }, () => {
    const { flow } = sandbox('unknown');
    const r = flow('validate', 'no-such-tower');
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/not found: .*no-such-tower\n/);
    expect(r.stderr).toContain('copy --list');
    expect(r.stderr).toContain('library list');
  });
});

describe('cli tower names (#562): arguments and command boundaries', () => {
  it('resolves a bare tower argument before dispatch, refusing an unknown one with exit 1', { timeout: 30_000 }, () => {
    const { flow } = sandbox('bare');
    const r = flow('no-such-bare-tower');
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/not found: .*no-such-bare-tower\n/);
  });

  it('resolves several arguments, a name next to a path', { timeout: 30_000 }, () => {
    const { cwd, flow } = sandbox('multi');
    const local = towerFolder(cwd, 'here');
    const r = flow('validate', 'dev-squad', local, '--json');
    expect(r.status).toBe(0);
    const { projects } = JSON.parse(r.stdout);
    expect(projects).toEqual(expect.arrayContaining(['dev-squad/dev-squad.tower.yaml', 'here/main.tower.yaml']));
  });

  it('leaves copy --list and an unrelated command untouched by name resolution', { timeout: 30_000 }, () => {
    const { flow } = sandbox('boundary');
    expect(flow('copy', '--list').status).toBe(0);
    const r = flow('copy', 'dev-squad-not-an-example');
    expect(r.stderr).toContain('unknown example "dev-squad-not-an-example"');
    expect(r.stderr).not.toContain('not found:');
  });

  it('keeps export without --pdf out of name resolution', { timeout: 30_000 }, () => {
    const { flow } = sandbox('export-boundary');
    const r = flow('export', 'dev-squad');
    expect(r.stderr).not.toContain('not found: dev-squad');
  });
});

describe('cli tower names (#563): a close name that is a path', () => {
  it('resolves an existing folder near a command name as a path, with no suggestion', { timeout: 30_000 }, () => {
    const { cwd, flow } = sandbox('serv-folder');
    towerFolder(cwd, 'serv');
    const r = flow('serv', '--bogus');
    expect(r.status).toBe(1);
    expect(r.stderr).not.toMatch(/did you mean/i);
    expect(r.stderr).toContain('--bogus');
  });
});

describe('cli tower names (#563): a library name that is close to a command', () => {
  it('does not suggest a command for a library folder named like one, and reaches option parsing', { timeout: 30_000 }, () => {
    const folder = towerFolder(join(root, 'reports-library', 'towers'), 'reports');
    const { flow } = sandbox('reports-library', [folder]);
    const r = flow('reports', '--bogus');
    expect(r.status).toBe(1);
    expect(r.stderr).not.toMatch(/did you mean/i);
    expect(r.stderr).toContain('--bogus');
  });
});

describe('cli tower names (#562): help', () => {
  it('prints which commands take a tower name, and that a path wins over one', { timeout: 30_000 }, () => {
    const { flow } = sandbox('help');
    const r = flow('--help');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Bare tower arguments, serve, validate, audit and export --pdf also take');
    expect(r.stdout).toContain('a name (case-insensitive)');
    expect(r.stdout).toContain('A path that exists always wins over a name.');
  });
});
