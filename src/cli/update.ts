import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { argv, exit } from 'node:process';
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

if (isMainModule(import.meta.url)) {
  const { version } = JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf8')) as { version: string };
  const info = await checkForUpdate({ current: version, force: true });
  const report = updateReport(info, PKG_ROOT);
  console.log(argv.includes('--json') ? JSON.stringify(updateJson(info, PKG_ROOT)) : report.lines.join('\n'));
  exit(report.exit);
}
