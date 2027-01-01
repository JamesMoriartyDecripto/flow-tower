import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { createInterface } from 'node:readline/promises';
import { dirname, join } from 'node:path';
import { argv, exit, stdin, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';
import { isNpxCopy } from '../../bin/ts-script.js';
import { checkForUpdate, packageUpdateCommand, type UpdateInfo } from '../server/update.ts';
import { isMainModule } from './main-module.ts';

const PKG_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function updateCommandFor(root: string): string {
  return packageUpdateCommand(root) ?? (isNpxCopy(root) ? 'npx flow-tower@latest' : 'npm install flow-tower@latest');
}

const ERROR_LINES: Record<NonNullable<UpdateInfo['error']>, string> = {
  offline: 'could not reach GitHub: check the network and try again',
  unavailable: 'GitHub did not answer the request: try again later',
};

/** What `flow-tower update` prints and its exit code: 0 up to date, 2 the check failed, 3 a newer release (nothing changed). */
export function updateReport(info: UpdateInfo, root: string): { exit: number; lines: string[] } {
  if (info.error) return { exit: 2, lines: [ERROR_LINES[info.error]] };
  if (!info.newer) return { exit: 0, lines: [`flow-tower ${info.current} is up to date`] };
  return {
    exit: 3,
    lines: [
      `installed: ${info.current}`,
      `new: ${info.latest}`,
      `release: ${info.url}`,
      `update: ${updateCommandFor(root)}`,
    ],
  };
}

/** The `--json` object of `flow-tower update`: the fields that are set, the update command included. */
export function updateJson(info: UpdateInfo, root: string): Record<string, unknown> {
  const fields = {
    current: info.current, latest: info.latest, newer: info.newer, url: info.url, command: updateCommandFor(root), error: info.error,
  };
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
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
  gitOutput: (cwd: string, args: string[]) => string;
  run: (command: string, cwd: string) => number;
  readVersion: (root: string) => string;
  skillsBehind: () => Promise<SkillsBehind[]>;
}

/** The skills of the package as it is on disk now: a dynamic import, so an update that just ran is seen. */
async function behindSkills(): Promise<SkillsBehind[]> {
  const { skillsBehind } = await import('../../bin/skills.js');
  return skillsBehind({ pkgRoot: PKG_ROOT, home: homedir() });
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
    gitOutput: (cwd, args) => spawnSync('git', args, { cwd, encoding: 'utf8' }).stdout ?? '',
    run: (command, cwd) => spawnSync(command, { cwd, shell: true, stdio: 'inherit' }).status ?? 1,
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
    await printSkillsBehind(io);
    return 0;
  }
  if (report.exit !== 3 || !io.interactive) return report.exit;
  if (existsSync(join(root, '.git'))) {
    if (io.gitOutput(root, ['status', '--porcelain']).trim()) {
      io.print('this clone has uncommitted changes: commit or stash them first');
      return 1;
    }
    const branch = io.gitOutput(root, ['rev-parse', '--abbrev-ref', 'HEAD']).trim();
    if (branch !== 'main') {
      io.print(`this clone is on ${branch}, not on main`);
      return 1;
    }
  }
  const answer = await io.ask('Run it now? [y/N] ');
  if (!/^y(es)?$/i.test(answer?.trim() ?? '')) return 3;
  const code = io.run(updateCommandFor(root), root);
  if (code !== 0) {
    io.print(`the update command failed with exit code ${code}`);
    return 1;
  }
  const version = io.readVersion(root);
  if (version === info.current) {
    io.print(`the command ended but the version is still ${version}`);
    return 1;
  }
  io.print(`updated ${info.current} -> ${version}`);
  io.print('restart the open servers (flow-tower ps lists them)');
  io.print('flow-tower squad init <project> --force in the projects that have the squad');
  await printSkillsBehind(io);
  return 0;
}

/** One line per skill folder that is behind, with the install command that brings it up to date. */
async function printSkillsBehind(io: UpdateIo): Promise<void> {
  for (const { target, folder, changed, missing } of await io.skillsBehind()) {
    io.print(`skills behind in ${folder}: ${[...changed, ...missing].join(', ')}`);
    io.print(`  flow-tower install-skill --target ${target} replaces those files, edits included`);
  }
}

if (isMainModule(import.meta.url)) {
  const { version } = JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf8')) as { version: string };
  const info = await checkForUpdate({ current: version, force: true });
  if (argv.includes('--json')) {
    const skills = await behindSkills();
    console.log(JSON.stringify(skills.length ? { ...updateJson(info, PKG_ROOT), skills } : updateJson(info, PKG_ROOT)));
    exit(updateReport(info, PKG_ROOT).exit);
  }
  const interactive = !argv.includes('--check') && Boolean(stdin.isTTY && stdout.isTTY);
  exit(await runUpdate(info, PKG_ROOT, terminalIo(interactive)));
}
