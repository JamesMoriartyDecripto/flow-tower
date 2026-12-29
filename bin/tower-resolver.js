import { existsSync, readdirSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cliName } from './cli-name.js';
import { libraryPaths } from './config-file.js';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const COMMANDS = new Set([
  'emit', 'init', 'serve', 'validate', 'audit', 'copy', 'check-example', 'token', 'config', 'library', 'connect', 'share',
  'unshare', 'history', 'export', 'report', 'squad', 'guide', 'install-skill', 'hooks', 'service',
]);

const towerName = (path) => basename(path).replace(/\.tower\.yaml$/, '').toLowerCase();

function exampleFolders(checkout) {
  const root = join(checkout, 'examples');
  return [root, join(root, 'starters')]
    .filter((dir) => existsSync(dir))
    .flatMap((dir) => readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
      .map((e) => join(dir, e.name)))
    .filter((dir) => readdirSync(dir).some((f) => f.endsWith('.tower.yaml')));
}

function matchesFor(arg, { env, cwd, checkout, examples }) {
  const abs = resolve(cwd, arg);
  if (existsSync(abs)) return [abs];
  const key = arg.toLowerCase();
  const inLibrary = [...new Set(libraryPaths({ env }).map((p) => resolve(p)))]
    .filter((p) => existsSync(p) && towerName(p) === key);
  if (inLibrary.length) return inLibrary;
  const root = join(checkout, 'examples');
  return examples.filter((dir) => key === relative(root, dir).toLowerCase() || key === basename(dir).toLowerCase());
}

/**
 * Replaces each tower name among the positionals with its path. A bare first word that is not a command is
 * a tower argument; serve, validate, audit and export --pdf resolve their arguments; every other command
 * comes back untouched. `problems` lists what to print before exiting 1.
 */
export function resolveTowerArgs(positionals, { pdf = false, env = process.env, cwd = process.cwd(), checkout = CHECKOUT } = {}) {
  const [head, ...rest] = positionals;
  const bare = !COMMANDS.has(head);
  const named = bare || ['serve', 'validate', 'audit'].includes(head) || (head === 'export' && pdf);
  if (!named) return { args: positionals, problems: [] };
  const targets = bare ? positionals : rest;
  const examples = exampleFolders(checkout);
  const args = [];
  const problems = [];
  for (const arg of targets) {
    const matches = matchesFor(arg, { env, cwd, checkout, examples });
    if (matches.length === 1) args.push(matches[0]);
    else if (matches.length > 1) problems.push(`ambiguous name "${arg}" matches ${matches.join(', ')}: pass a path`);
    else {
      const cli = cliName({ env, checkout });
      problems.push(`not found: ${arg}`, `  list the examples: ${cli} copy --list`, `  list your library: ${cli} library list`);
    }
  }
  return { args: bare ? args : [head, ...args], problems };
}
