import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { runUpdate, updateJson, updateReport, type UpdateIo } from '../src/cli/update.ts';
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

/** A fake terminal, shell and git: records the printed lines and the command run, answers the question with `answer`. */
function fakeIo(over: Partial<UpdateIo> & { answer?: string | undefined; version?: string; code?: number; status?: string; branch?: string } = {}) {
  const printed: string[] = [];
  const ran: string[] = [];
  const io: UpdateIo = {
    interactive: true,
    skillsBehind: async () => [],
    print: (line) => printed.push(line),
    ask: async () => over.answer,
    gitOutput: (_cwd, args) => (args[0] === 'status' ? (over.status ?? '') : `${over.branch ?? 'main'}\n`),
    run: (command) => { ran.push(command); return over.code ?? 0; },
    readVersion: () => over.version ?? '1.1.0',
    ...over,
  };
  return { io, printed, ran };
}

describe('flow-tower update: asking before it runs', () => {
  const plain = () => {
    const dir = join(root, `plain-${Math.random().toString(36).slice(2)}`);
    mkdirSync(dir, { recursive: true });
    return dir;
  };

  it('runs the shown command on yes, then reports the new version and the two follow-up lines', async () => {
    const dir = projectCopy();
    const { io, printed, ran } = fakeIo({ answer: 'yes', version: '1.1.0' });
    expect(await runUpdate(RELEASE, dir, io)).toBe(0);
    expect(ran).toEqual(['npm install flow-tower@latest']);
    expect(printed.slice(-3)).toEqual([
      'updated 1.0.0 -> 1.1.0',
      'restart the open servers (flow-tower ps lists them)',
      'flow-tower squad init <project> --force in the projects that have the squad',
    ]);
  });

  it('accepts y in any case', async () => {
    const { io, ran } = fakeIo({ answer: 'Y' });
    expect(await runUpdate(RELEASE, plain(), io)).toBe(0);
    expect(ran).toHaveLength(1);
  });

  it('changes nothing and exits 3 on no', async () => {
    const { io, ran } = fakeIo({ answer: 'no' });
    expect(await runUpdate(RELEASE, plain(), io)).toBe(3);
    expect(ran).toEqual([]);
  });

  it('changes nothing and exits 3 at end of input', async () => {
    const { io, ran } = fakeIo({ answer: undefined });
    expect(await runUpdate(RELEASE, plain(), io)).toBe(3);
    expect(ran).toEqual([]);
  });

  it('does not ask without a terminal, and exits 3', async () => {
    const { io, ran, printed } = fakeIo({ interactive: false });
    expect(await runUpdate(RELEASE, plain(), io)).toBe(3);
    expect(ran).toEqual([]);
    expect(printed.at(-1)).toBe('update: npm install flow-tower@latest');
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

  it('names the skill folders that are behind after an update, with the install command', async () => {
    const behind = [{ target: 'claude', folder: '/home/u/.claude/skills', changed: ['flow-tower'], missing: ['flow-tower-trace'] }];
    const { io, printed } = fakeIo({ answer: 'yes', version: '1.1.0', skillsBehind: async () => behind });
    expect(await runUpdate(RELEASE, projectCopy(), io)).toBe(0);
    expect(printed.slice(-2)).toEqual([
      'skills behind in /home/u/.claude/skills: flow-tower, flow-tower-trace',
      '  flow-tower install-skill --target claude replaces those files, edits included',
    ]);
  });

  it('names the skill folders that are behind when already up to date, exit 0', async () => {
    const behind = [{ target: 'codex', folder: '/home/u/.agents/skills', changed: [], missing: ['flow-tower-squad'] }];
    const { io, printed } = fakeIo({ skillsBehind: async () => behind });
    expect(await runUpdate({ current: '1.0.0', newer: false }, plain(), io)).toBe(0);
    expect(printed).toEqual([
      'flow-tower 1.0.0 is up to date',
      'skills behind in /home/u/.agents/skills: flow-tower-squad',
      '  flow-tower install-skill --target codex replaces those files, edits included',
    ]);
  });

  it('prints no skill line when nothing is behind', async () => {
    const { io, printed } = fakeIo();
    expect(await runUpdate({ current: '1.0.0', newer: false }, plain(), io)).toBe(0);
    expect(printed).toEqual(['flow-tower 1.0.0 is up to date']);
  });

  it('exits 1 with the exit code when the command fails', async () => {
    const { io, printed } = fakeIo({ answer: 'y', code: 7 });
    expect(await runUpdate(RELEASE, plain(), io)).toBe(1);
    expect(printed.at(-1)).toBe('the update command failed with exit code 7');
  });

  it('exits 1 when the version is unchanged after the command', async () => {
    const { io, printed } = fakeIo({ answer: 'yes', version: '1.0.0' });
    expect(await runUpdate(RELEASE, plain(), io)).toBe(1);
    expect(printed.at(-1)).toBe('the command ended but the version is still 1.0.0');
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
