import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { TS_COMMANDS } from '../bin/commands.js';
import { loadSkillsBehind, runUpdate, updateJson, updateReport, type UpdateIo } from '../src/cli/update.ts';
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

/** The node form of the CLI for a copy at `dir`, which is not on PATH: the form the hints print there. */
function cliAt(dir: string): string {
  return `node ${join(dir, 'bin', 'flow-tower.js')}`;
}

/** A folder that looks like a global install: npm's flow-tower command sits in the prefix's bin beside lib. */
function globalCopy(): string {
  const dir = join(root, 'lib', 'node_modules', 'flow-tower');
  mkdirSync(join(dir, 'bin'), { recursive: true });
  writeFileSync(join(dir, 'bin', 'flow-tower.js'), '');
  mkdirSync(join(root, 'bin'), { recursive: true });
  rmSync(join(root, 'bin', 'flow-tower'), { force: true });
  symlinkSync(join(dir, 'bin', 'flow-tower.js'), join(root, 'bin', 'flow-tower'));
  return dir;
}

function unknownCopy(): string {
  const dir = join(root, 'unknown-prefix', 'lib', 'node_modules', 'flow-tower');
  mkdirSync(dir, { recursive: true });
  return dir;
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
    expect(updateReport(RELEASE, globalCopy()).lines.at(-1)).toBe('update: npm install -g flow-tower@latest');
  });

  it('names npx for an npx copy, which has no command of its own', () => {
    const npx = join(root, '_npx', '123', 'node_modules', 'flow-tower');
    mkdirSync(npx, { recursive: true });
    expect(updateReport(RELEASE, npx).lines.at(-1)).toBe('update: npx flow-tower@latest');
  });

  it('names the project install in that project for a copy inside a project', () => {
    expect(updateReport(RELEASE, projectCopy()).lines.at(-1)).toBe(`update: cd ${join(root, 'my-app')} && npm install flow-tower@latest`);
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
      command: `cd ${join(root, 'my-app')} && npm install flow-tower@latest`,
    });
  });

  it('carries the error and leaves out latest and url when the check failed', () => {
    expect(updateJson({ current: '1.0.0', newer: false, error: 'offline' }, globalCopy())).toEqual({
      current: '1.0.0', newer: false, command: 'npm install -g flow-tower@latest', error: 'offline',
    });
  });

  it('carries the skills behind when there are some', () => {
    const skills = [{ target: 'codex', folder: '/home/u/.agents/skills', changed: [], missing: ['flow-tower-squad'] }];
    expect(updateJson({ current: '1.0.0', newer: false }, globalCopy(), skills)).toEqual({
      current: '1.0.0', newer: false, command: 'npm install -g flow-tower@latest', skills,
    });
  });

  it('leaves out skills when none are behind', () => {
    expect(updateJson({ current: '1.0.0', newer: false }, globalCopy(), [])).not.toHaveProperty('skills');
  });

  it('gives the update entry of the table --check and --json back to the script', () => {
    const entry = TS_COMMANDS.find((c) => c.name === 'update');
    expect(entry?.extra({ check: true, json: true })).toEqual(['--check', '--json']);
    expect(entry?.extra({ check: false, json: false })).toEqual([]);
  });
});

/** A fake terminal, shell and git: records the printed lines and the command run, answers the question with `answer`. */
function fakeIo(over: Partial<UpdateIo> & { answer?: string | undefined; version?: string; code?: number; status?: string; branch?: string; gitError?: string; at?: string } = {}) {
  const printed: string[] = [];
  const ran: string[] = [];
  const ranIn: string[] = [];
  const asked: string[] = [];
  const moved: string[] = [];
  const io: UpdateIo = {
    interactive: true,
    skillsBehind: async () => [],
    print: (line) => printed.push(line),
    ask: async (question) => { asked.push(question); return over.answer; },
    gitOutput: (_cwd, args) => (over.gitError ? { stdout: '', error: over.gitError }
      : { stdout: args[0] === 'status' ? (over.status ?? '') : `${over.branch ?? 'main'}\n` }),
    run: (command, cwd) => { ran.push(command); ranIn.push(cwd); return over.code ?? 0; },
    cwd: () => over.at ?? join(root, 'elsewhere'),
    chdir: (dir) => moved.push(dir),
    readVersion: () => over.version ?? '1.1.0',
    ...over,
  };
  return { io, printed, ran, ranIn, asked, moved };
}

describe('flow-tower update: asking before it runs', () => {
  const plain = () => {
    const dir = join(root, `plain-${Math.random().toString(36).slice(2)}`);
    mkdirSync(dir, { recursive: true });
    return dir;
  };

  it('runs the shown command on yes, then reports the new version and the follow-up lines', async () => {
    const dir = globalCopy();
    const { io, printed, ran } = fakeIo({ answer: 'yes', version: '1.1.0' });
    expect(await runUpdate(RELEASE, dir, io)).toBe(0);
    expect(ran).toEqual(['npm install -g flow-tower@latest']);
    const cli = cliAt(dir);
    expect(printed.slice(-3)).toEqual([
      'updated 1.0.0 -> 1.1.0',
      `restart the open servers (${cli} ps lists them)`,
      `${cli} squad init <project> --force in the projects that have the squad`,
    ]);
  });

  it('accepts y in any case', async () => {
    const { io, ran } = fakeIo({ answer: 'Y' });
    expect(await runUpdate(RELEASE, globalCopy(), io)).toBe(0);
    expect(ran).toHaveLength(1);
  });

  it('changes nothing and exits 3 on no', async () => {
    const { io, ran } = fakeIo({ answer: 'no' });
    expect(await runUpdate(RELEASE, globalCopy(), io)).toBe(3);
    expect(ran).toEqual([]);
  });

  it('changes nothing and exits 3 at end of input', async () => {
    const { io, ran } = fakeIo({ answer: undefined });
    expect(await runUpdate(RELEASE, globalCopy(), io)).toBe(3);
    expect(ran).toEqual([]);
  });

  it('does not ask without a terminal, and exits 3', async () => {
    const { io, ran, printed } = fakeIo({ interactive: false });
    expect(await runUpdate(RELEASE, globalCopy(), io)).toBe(3);
    expect(ran).toEqual([]);
    expect(printed.at(-1)).toBe('update: npm install -g flow-tower@latest');
  });

  it('never asks and never runs in a project copy, and exits 3', async () => {
    const { io, ran, asked, printed } = fakeIo({ answer: 'yes' });
    expect(await runUpdate(RELEASE, projectCopy(), io)).toBe(3);
    expect(asked).toEqual([]);
    expect(ran).toEqual([]);
    expect(printed.at(-1)).toBe(`update: cd ${join(root, 'my-app')} && npm install flow-tower@latest`);
  });

  it('never asks and never runs in an unknown copy, and exits 3 with the package manager line', async () => {
    const dir = unknownCopy();
    const { io, ran, asked, printed } = fakeIo({ answer: 'yes' });
    expect(await runUpdate(RELEASE, dir, io)).toBe(3);
    expect(asked).toEqual([]);
    expect(ran).toEqual([]);
    expect(printed.at(-1)).toBe('update: with the package manager that installed this copy, such as pnpm add -g flow-tower@latest');
    expect(updateJson(RELEASE, dir)).not.toHaveProperty('command');
  });

  it('never asks and never runs in an npx copy, and exits 3', async () => {
    const npx = join(root, '_npx', '456', 'node_modules', 'flow-tower');
    mkdirSync(npx, { recursive: true });
    const { io, ran, asked } = fakeIo({ answer: 'yes' });
    expect(await runUpdate(RELEASE, npx, io)).toBe(3);
    expect(asked).toEqual([]);
    expect(ran).toEqual([]);
  });

  it('refuses a clone with uncommitted changes before asking, exit 1', async () => {
    const clone = join(root, 'dirty-clone');
    mkdirSync(join(clone, '.git'), { recursive: true });
    const { io, ran, printed } = fakeIo({ status: ' M src/a.ts\n' });
    expect(await runUpdate(RELEASE, clone, io)).toBe(1);
    expect(printed.at(-1)).toBe('this clone has uncommitted changes: commit or stash them first');
    expect(ran).toEqual([]);
  });

  it('refuses a clone on another branch, exit 1', async () => {
    const clone = join(root, 'branch-clone');
    mkdirSync(join(clone, '.git'), { recursive: true });
    const { io, ran, printed } = fakeIo({ branch: 'feature/x' });
    expect(await runUpdate(RELEASE, clone, io)).toBe(1);
    expect(printed.at(-1)).toBe('this clone is on feature/x, not on main');
    expect(ran).toEqual([]);
  });

  it('runs the plain command in the package root, never a command with the root in it', async () => {
    const clone = join(root, 'my clone & co');
    mkdirSync(join(clone, '.git'), { recursive: true });
    const { io, ran, ranIn } = fakeIo({ answer: 'yes', version: '1.1.0' });
    expect(await runUpdate(RELEASE, clone, io)).toBe(0);
    expect(ran).toEqual(['git pull && npm install']);
    expect(ranIn).toEqual([clone]);
  });

  it('runs a global reinstall from the home folder, never from the package root', async () => {
    const dir = globalCopy();
    const { io, ranIn } = fakeIo({ answer: 'yes', version: '1.1.0' });
    expect(await runUpdate(RELEASE, dir, io)).toBe(0);
    expect(ranIn).toEqual([homedir()]);
  });

  it('moves out of the package root of a global install before the reinstall when it is the working folder', async () => {
    const dir = globalCopy();
    const { io, moved, ranIn } = fakeIo({ answer: 'yes', version: '1.1.0', at: join(dir, 'bin') });
    expect(await runUpdate(RELEASE, dir, io)).toBe(0);
    expect(moved).toEqual([homedir()]);
    expect(ranIn).toEqual([homedir()]);
  });

  it('does not move when the working folder is outside the package root of a global install', async () => {
    const dir = globalCopy();
    const { io, moved } = fakeIo({ answer: 'yes', version: '1.1.0', at: root });
    expect(await runUpdate(RELEASE, dir, io)).toBe(0);
    expect(moved).toEqual([]);
  });

  it('runs a clone in the package root and does not move it', async () => {
    const clone = join(root, 'inside-clone');
    mkdirSync(join(clone, '.git'), { recursive: true });
    const { io, moved, ranIn } = fakeIo({ answer: 'yes', version: '1.1.0', at: clone });
    expect(await runUpdate(RELEASE, clone, io)).toBe(0);
    expect(ranIn).toEqual([clone]);
    expect(moved).toEqual([]);
  });

  it('refuses a clone when git cannot answer, with its first line, exit 1', async () => {
    const clone = join(root, 'broken-clone');
    mkdirSync(join(clone, '.git'), { recursive: true });
    const { io, ran, asked, printed } = fakeIo({ answer: 'yes', gitError: 'fatal: not a git repository' });
    expect(await runUpdate(RELEASE, clone, io)).toBe(1);
    expect(printed.at(-1)).toBe('git could not read this clone: fatal: not a git repository');
    expect(asked).toEqual([]);
    expect(ran).toEqual([]);
  });

  it('names the skill folders that differ from this version after an update, with the install command', async () => {
    const behind = [{ target: 'claude', folder: '/home/u/.claude/skills', changed: ['flow-tower'], missing: ['flow-tower-trace'] }];
    const { io, printed } = fakeIo({ answer: 'yes', version: '1.1.0', skillsBehind: async () => behind });
    expect(await runUpdate(RELEASE, globalCopy(), io)).toBe(0);
    expect(printed.slice(-2)).toEqual([
      'installed skills that differ from this version, in /home/u/.claude/skills: flow-tower, flow-tower-trace',
      `  ${cliAt(globalCopy())} install-skill --target claude replaces those files, edits included`,
    ]);
  });

  it('names the skill folders that differ when already up to date, exit 0', async () => {
    const behind = [{ target: 'codex', folder: '/home/u/.agents/skills', changed: [], missing: ['flow-tower-squad'] }];
    const { io, printed } = fakeIo({ skillsBehind: async () => behind });
    const dir = plain();
    expect(await runUpdate({ current: '1.0.0', newer: false }, dir, io)).toBe(0);
    expect(printed.slice(1)).toEqual([
      'installed skills that differ from this version, in /home/u/.agents/skills: flow-tower-squad',
      `  ${cliAt(dir)} install-skill --target codex replaces those files, edits included`,
    ]);
  });

  it('prints no skill line when nothing is behind', async () => {
    const { io, printed } = fakeIo();
    expect(await runUpdate({ current: '1.0.0', newer: false }, plain(), io)).toBe(0);
    expect(printed).toEqual(['flow-tower 1.0.0 is up to date']);
  });

  it('exits 1 with the exit code when the command fails', async () => {
    const { io, printed } = fakeIo({ answer: 'y', code: 7 });
    expect(await runUpdate(RELEASE, globalCopy(), io)).toBe(1);
    expect(printed.at(-1)).toBe('the update command failed with exit code 7');
  });

  it('exits 1 when the version is unchanged after the command', async () => {
    const { io, printed } = fakeIo({ answer: 'yes', version: '1.0.0' });
    expect(await runUpdate(RELEASE, globalCopy(), io)).toBe(1);
    expect(printed.at(-1)).toBe('the command ended but the version is still 1.0.0');
  });
});

describe('flow-tower update: a package without the skills module', () => {
  it('names no skills and keeps exit 0 when bin/skills.js cannot be loaded', async () => {
    const missing = Object.assign(new Error('Cannot find module'), { code: 'ERR_MODULE_NOT_FOUND' });
    expect(await loadSkillsBehind(() => Promise.reject(missing))).toEqual([]);
  });

  it('does not hide any other error of the skills module', async () => {
    const broken = Object.assign(new Error('boom'), { code: 'ERR_INVALID_ARG_TYPE' });
    await expect(loadSkillsBehind(() => Promise.reject(broken))).rejects.toThrow('boom');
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
