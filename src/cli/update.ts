import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { createInterface } from 'node:readline/promises';
import { dirname, join, sep } from 'node:path';
import { argv, chdir, cwd as workingFolder, exit, stdin, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';
import { cliName } from '../../bin/cli-name.js';
import { checkForUpdate, updatePlan, type UpdateInfo } from '../server/update.ts';
import { isMainModule } from './main-module.ts';

const PKG_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const UNKNOWN_UPDATE = 'with the package manager that installed this copy, such as pnpm add -g flow-tower@latest';

const ERROR_LINES: Record<NonNullable<UpdateInfo['error']>, string> = {
  offline: 'could not reach GitHub: check the network and try again',
  unavailable: 'GitHub did not answer the request: try again later',
};

/** What `flow-tower update` prints and its exit code: 0 up to date, 2 the check failed, 3 a newer release that was not installed. */
export function updateReport(info: UpdateInfo, root: string): { exit: number; lines: string[] } {
  if (info.error) return { exit: 2, lines: [ERROR_LINES[info.error]] };
  if (!info.newer) return { exit: 0, lines: [`flow-tower ${info.current} is up to date`] };
  return {
    exit: 3,
    lines: [
      `installed: ${info.current}`,
      `new: ${info.latest}`,
      `release: ${info.url}`,
      `update: ${updatePlan(root).shown ?? UNKNOWN_UPDATE}`,
    ],
  };
}

/** The `--json` object of `flow-tower update`: the fields that are set, the update command included, and the skills behind when there are any. */
export function updateJson(info: UpdateInfo, root: string, skills: SkillsBehind[] = []): Record<string, unknown> {
  const fields = {
    current: info.current, latest: info.latest, newer: info.newer, url: info.url, command: updatePlan(root).shown, error: info.error,
  };
  const json = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
  return skills.length ? { ...json, skills } : json;
}

/** A user skill folder with installed Flow Tower skills that differ from this package: the names that are behind. */
export interface SkillsBehind {
  target: string;
  folder: string;
  changed: string[];
  missing: string[];
}

/** The outside world of `flow-tower update`: every call that reads or changes something beyond the arguments. */
export interface UpdateIo {
  interactive: boolean;
  print: (line: string) => void;
  ask: (question: string) => Promise<string | undefined>;
  gitOutput: (cwd: string, args: string[]) => { stdout: string; error?: string };
  run: (command: string, cwd: string) => number;
  cwd: () => string;
  chdir: (dir: string) => void;
  readVersion: (root: string) => string;
  skillsBehind: () => Promise<SkillsBehind[]>;
}

type SkillsModule = { skillsBehind: (opts: { pkgRoot: string; home: string }) => SkillsBehind[] };

/**
 * The skills behind, from a module loaded now: an update that just ran is seen. A package from before the skills
 * module has none, so a missing module names no skills; any other error of the module is raised.
 */
export async function loadSkillsBehind(load: () => Promise<SkillsModule>): Promise<SkillsBehind[]> {
  const skills = await load().catch((err: NodeJS.ErrnoException) => {
    if (err.code === 'ERR_MODULE_NOT_FOUND') return undefined;
    throw err;
  });
  return skills ? skills.skillsBehind({ pkgRoot: PKG_ROOT, home: homedir() }) : [];
}

function behindSkills(): Promise<SkillsBehind[]> {
  return loadSkillsBehind(() => import('../../bin/skills.js'));
}

/** The real outside world: the terminal, the shell, git and the package.json on disk. */
export function terminalIo(interactive: boolean): UpdateIo {
  return {
    interactive,
    skillsBehind: behindSkills,
    print: (line) => console.log(line),
    ask: async (question) => {
      const rl = createInterface({ input: stdin, output: stdout });
      try {
        return await new Promise<string | undefined>((resolve) => {
          rl.once('close', () => resolve(undefined));
          rl.question(question).then(resolve, () => resolve(undefined));
        });
      } finally {
        rl.close();
      }
    },
    gitOutput: (cwd, args) => {
      const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
      if (r.error) return { stdout: '', error: r.error.message };
      if (r.status !== 0) return { stdout: '', error: r.stderr.split('\n')[0] || `exit code ${r.status}` };
      return { stdout: r.stdout };
    },
    run: (command, folder) => spawnSync(command, { cwd: folder, shell: true, stdio: 'inherit' }).status ?? 1,
    cwd: () => workingFolder(),
    chdir,
    readVersion: (root) => (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string }).version,
  };
}

/**
 * Prints the report; with a newer release in a terminal, asks before running the update command. A clone must be
 * clean and on main first. Returns the exit code: 3 when nothing ran, 1 when the update refused or failed.
 */
export async function runUpdate(info: UpdateInfo, root: string, io: UpdateIo): Promise<number> {
  const report = updateReport(info, root);
  report.lines.forEach(io.print);
  if (report.exit === 0) {
    await printSkillsBehind(io, cliName({ checkout: root }));
    return 0;
  }
  const { kind, run } = updatePlan(root);
  if (report.exit !== 3 || !io.interactive || !run) return report.exit;
  if (kind === 'clone') {
    const status = io.gitOutput(root, ['status', '--porcelain']);
    const branch = io.gitOutput(root, ['rev-parse', '--abbrev-ref', 'HEAD']);
    const failure = status.error ?? branch.error;
    if (failure !== undefined) {
      io.print(`git could not read this clone: ${failure}`);
      return 1;
    }
    if (status.stdout.trim()) {
      io.print('this clone has uncommitted changes: commit or stash them first');
      return 1;
    }
    if (branch.stdout.trim() !== 'main') {
      io.print(`this clone is on ${branch.stdout.trim()}, not on main`);
      return 1;
    }
  }
  const answer = await io.ask('Run it now? [y/N] ');
  if (!/^y(es)?$/i.test(answer?.trim() ?? '')) return 3;
  const runIn = kind === 'global' ? homedir() : root;
  if (runIn !== root && isInside(io.cwd(), root)) io.chdir(runIn);
  const code = io.run(run, runIn);
  if (code !== 0) {
    io.print(`the update command failed with exit code ${code}`);
    return 1;
  }
  const version = io.readVersion(root);
  if (version === info.current) {
    io.print(`the command ended but the version is still ${version}`);
    return 1;
  }
  const cli = cliName({ checkout: root });
  io.print(`updated ${info.current} -> ${version}`);
  io.print(`restart the open servers (${cli} ps lists them)`);
  io.print(`${cli} squad init <project> --force in the projects that have the squad`);
  await printSkillsBehind(io, cli);
  return 0;
}

function isInside(folder: string, root: string): boolean {
  return folder === root || folder.startsWith(root + sep);
}

/** One line per skill folder that is behind, with the install command that brings it up to date. */
async function printSkillsBehind(io: UpdateIo, cli: string): Promise<void> {
  for (const { target, folder, changed, missing } of await io.skillsBehind()) {
    io.print(`installed skills that differ from this version, in ${folder}: ${[...changed, ...missing].join(', ')}`);
    io.print(`  ${cli} install-skill --target ${target} replaces those files, edits included`);
  }
}

if (isMainModule(import.meta.url)) {
  const { version } = JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf8')) as { version: string };
  const info = await checkForUpdate({ current: version, force: true });
  if (argv.includes('--json')) {
    console.log(JSON.stringify(updateJson(info, PKG_ROOT, await behindSkills())));
    exit(updateReport(info, PKG_ROOT).exit);
  }
  const interactive = !argv.includes('--check') && Boolean(stdin.isTTY && stdout.isTTY);
  exit(await runUpdate(info, PKG_ROOT, terminalIo(interactive)));
}
