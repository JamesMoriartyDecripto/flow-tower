/**
 * The command name to print in a hint (#193). `npm link` is not in the README, so most users have no
 * `flow-tower` on PATH: a bare `flow-tower …` hint then fails when pasted. Plain JS so bin/ and the
 * TypeScript CLI (src/cli) can both load it without a second Node.
 */
import { accessSync, constants, realpathSync } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isNpxCopy } from './ts-script.js';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * The hint for the OTHER machine (the server's Admin tab and `token add`): that machine's checkout is
 * unknown here, so the hint names the placeholder rather than this checkout's path.
 */
export const OTHER_MACHINE_SUFFIX = ' (or node <their checkout>/bin/flow-tower.js)';
export const OTHER_MACHINE_CLI = `flow-tower${OTHER_MACHINE_SUFFIX}`;

/**
 * POSIX single-quoting: the shell reads the value verbatim, so `$`, backticks and quotes in a path cannot run code
 * when the hint is pasted. An embedded `'` becomes `'\''` (close, escaped quote, reopen).
 */
export function shellQuote(value) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

/**
 * A path as one shell word. Only characters outside the safe set get quoted: a plain path stays readable in
 * the hint, and a path with a space, `"`, `$` or `'` still pastes as the same single word. On win32 the quotes
 * are double, which cmd.exe, PowerShell and Git Bash all read; a `$` or a backtick keeps the POSIX single quotes.
 */
export function shellPath(path, platform = process.platform) {
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(path)) return path;
  if (platform === 'win32' && !/[$`]/.test(path)) return `"${path}"`;
  return shellQuote(path);
}

/**
 * True when an executable `flow-tower` on PATH resolves to this checkout's CLI. `npm link` makes that
 * entry a symlink, so both sides go through realpath before they are compared.
 */
function onPathHere(env, cli) {
  let target;
  try { target = realpathSync(cli); } catch { return false; }
  for (const dir of (env.PATH ?? '').split(delimiter)) {
    if (!dir) continue;
    const candidate = join(dir, 'flow-tower');
    // The entry must exist; its target only needs to be this checkout's CLI, which runs through node, so
    // the target's own execute bit does not decide anything here.
    try {
      accessSync(candidate, constants.F_OK);
      if (realpathSync(candidate) === target) return true;
    } catch { /* not there, or a dangling link: keep looking */ }
  }
  return false;
}

/** `flow-tower` when it works from PATH, else the `node` form that always runs this checkout's CLI; `npx flow-tower` in an npx copy. */
export function cliName({ env = process.env, checkout = CHECKOUT } = {}) {
  if (isNpxCopy(checkout)) return 'npx flow-tower';
  const cli = join(checkout, 'bin', 'flow-tower.js');
  return onPathHere(env, cli) ? 'flow-tower' : `node ${shellPath(cli)}`;
}

/** The refusal for a command that would write a path into npx's temporary folder: install first, then run it. */
export function npxRefusal(command) {
  return `this copy of Flow Tower is temporary (npx): install it first with "npm install -g flow-tower", then run "flow-tower ${command}"`;
}
