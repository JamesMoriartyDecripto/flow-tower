import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { cliName } from '../bin/cli-name.js';
import { isNpxCopy } from '../bin/ts-script.js';
import { runHooks, type HooksContext } from '../src/cli/hooks.ts';
import { runService, type RunResult, type ServiceContext } from '../src/cli/service.ts';
import { squadInitRefusal } from '../src/cli/squad.ts';
import { PLAYWRIGHT_HINT } from '../src/cli/printDoc.ts';
import { packageUpdateCommand } from '../src/server/update.ts';

/**
 * What an installed copy says (#11): an npx copy names `npx flow-tower` and refuses the commands that write into
 * its temporary folder; a global copy offers the npm command as its update; a checkout keeps its own. Every path
 * here is a fake or a temp folder, so nothing is written under the user's home.
 */
const NPX_COPY = '/tmp/fake-npm-cache/_npx/1a2b3c/node_modules/flow-tower';
const scratch = mkdtempSync(join(tmpdir(), 'flow-tower-installed-'));
const GLOBAL_COPY = join(scratch, 'prefix', 'lib', 'node_modules', 'flow-tower');
mkdirSync(join(GLOBAL_COPY, 'bin'), { recursive: true });
writeFileSync(join(GLOBAL_COPY, 'bin', 'flow-tower.js'), '');
mkdirSync(join(scratch, 'prefix', 'bin'));
symlinkSync(join(GLOBAL_COPY, 'bin', 'flow-tower.js'), join(scratch, 'prefix', 'bin', 'flow-tower'));
const refusal = (command: string) => `this copy of Flow Tower is temporary (npx): install it first with "npm install -g flow-tower", then run "flow-tower ${command}"`;

afterAll(() => rmSync(scratch, { recursive: true, force: true }));
afterEach(() => vi.restoreAllMocks());

describe('an npx copy is told apart by its _npx folder', () => {
  it('recognises the temporary npx folder and not a checkout or a global install', () => {
    expect(isNpxCopy(NPX_COPY)).toBe(true);
    expect(isNpxCopy('/home/dev/flow-tower')).toBe(false);
    expect(isNpxCopy(GLOBAL_COPY)).toBe(false);
  });

  it('names the command `npx flow-tower` in an npx copy', () => {
    expect(cliName({ env: { PATH: '' }, checkout: NPX_COPY })).toBe('npx flow-tower');
  });
});

describe('commands that write into the npx folder refuse and write nothing', () => {
  it('hooks install, also with --dry-run, prints the refusal, exits 1 and writes no settings', () => {
    const home = join(scratch, 'home-hooks');
    mkdirSync(home);
    const ctx: HooksContext = { home, cwd: home, env: {}, checkout: NPX_COPY };
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(runHooks(['install', '--dry-run'], ctx)).toBe(1);
    expect(err).toHaveBeenCalledWith(refusal('hooks install --dry-run'));
    expect(existsSync(join(home, '.claude'))).toBe(false);
  });

  it('service install prints the refusal, exits 1 and runs no service manager', () => {
    const home = join(scratch, 'home-service');
    mkdirSync(home);
    const calls: string[] = [];
    const logs: string[] = [];
    const ctx: ServiceContext = {
      home, env: {}, checkout: NPX_COPY, node: '/usr/bin/node', platform: 'linux', uid: 501, user: 'dev',
      run: (cmd): RunResult => { calls.push(cmd); return { status: 0, stdout: '', stderr: '', missing: false }; },
      log: (line) => logs.push(line),
    };
    expect(runService(['install'], ctx)).toBe(1);
    expect(logs).toEqual([refusal('service install')]);
    expect(calls).toEqual([]);
  });

  it('squad init names the refusal in an npx copy and stays silent in a global one', () => {
    expect(squadInitRefusal(NPX_COPY, 'my-repo')).toBe(refusal('squad init my-repo'));
    expect(squadInitRefusal(GLOBAL_COPY, 'my-repo')).toBeUndefined();
  });

  it('hooks status still reads in an npx copy (it writes nothing)', () => {
    const home = join(scratch, 'home-status');
    mkdirSync(home);
    const ctx: HooksContext = { home, cwd: home, env: {}, checkout: NPX_COPY };
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
    runHooks(['status'], ctx);
    expect(err).not.toHaveBeenCalledWith(refusal('hooks status'));
  });
});

describe('the update command depends on where the copy lives', () => {
  const project = join(scratch, 'app');
  const inProject = join(project, 'node_modules', 'flow-tower');
  const checkout = join(scratch, 'checkout');
  mkdirSync(join(inProject), { recursive: true });
  writeFileSync(join(project, 'package.json'), '{}');
  mkdirSync(join(checkout, '.git'), { recursive: true });

  it('a global install reinstalls the latest package', () => {
    expect(packageUpdateCommand(GLOBAL_COPY)).toBe('npm install -g flow-tower@latest');
  });

  it('a copy inside a project, an npx copy and a bare folder have no command', () => {
    expect(packageUpdateCommand(inProject)).toBeUndefined();
    expect(packageUpdateCommand(NPX_COPY)).toBeUndefined();
    expect(packageUpdateCommand(join(scratch, 'loose'))).toBeUndefined();
  });

  it('a checkout keeps its git pull command', () => {
    expect(packageUpdateCommand(checkout)).toBe(`cd ${checkout} && git pull && npm install`);
  });
});

describe('the PDF browser hint names the Playwright install', () => {
  it('says what to run, in one line', () => {
    expect(PLAYWRIGHT_HINT).toBe('PDF printing needs Playwright: npm install -g @playwright/test, then npx playwright install chromium');
  });
});
