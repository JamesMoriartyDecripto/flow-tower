import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { COMMANDS, GROUPS } from './help-table.js';
import { OPTIONS } from './options.js';
import { towerMatches } from './tower-resolver.js';

const HELP_FLAGS = ['--help', '-h'];
const CLOSE_EDITS = 2;
const REPO = 'https://github.com/JamesMoriartyDecripto/flow-tower';

/** True when `name` is a command of the table (subcommands are named inside their command's summary). */
export function isCommand(name) {
  return COMMANDS.some((c) => c.name === name);
}

function positionalsOf(args) {
  return parseArgs({ args, options: OPTIONS, allowPositionals: true, strict: false }).positionals;
}

/** The first positional of the line: an option's value is never taken for a command (`--port 5399 serve` names serve). */
export function typedCommand(args) {
  return positionalsOf(args)[0];
}

function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/**
 * The stderr line for a mistyped command word, or undefined. A word that names a tower (a path, a library entry,
 * an example, or several of them) is never a typo. Any other word that is not a command is: with exactly one
 * command within two edits it names that command; after `help` any other such word is an unknown command.
 * Anything else is left to tower resolution.
 */
export function mistypedCommand(args) {
  const [first, second] = positionalsOf(args);
  const isHelp = first === 'help';
  const word = isHelp ? second : first;
  if (!word || isCommand(word) || towerMatches(word).length > 0) return undefined;
  const close = COMMANDS.filter((c) => editDistance(word, c.name) <= CLOSE_EDITS);
  if (close.length === 1) return `unknown command "${word}". Did you mean: flow-tower ${close[0].name}?`;
  return isHelp ? `unknown command "${word}"` : undefined;
}

const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

/** Headings are bold only on a terminal that takes styles: a pipe, NO_COLOR or TERM=dumb gets plain text. */
function headingStyle(stream, env) {
  return stream.isTTY && !env.NO_COLOR && env.TERM !== 'dumb'
    ? (text) => `${BOLD}${text}${RESET}`
    : (text) => text;
}

/** The grouped overview printed for no arguments, --help and -h. Every line stays within 80 columns. */
export function overview({ stream = process.stdout, env = process.env } = {}) {
  const heading = headingStyle(stream, env);
  const width = Math.max(...COMMANDS.map((c) => c.name.length)) + 2;
  const commands = GROUPS.flatMap((group) => [
    `  ${group}`,
    ...COMMANDS.filter((c) => c.group === group).map((c) => `    ${c.name.padEnd(width)}${c.summary}`),
  ]);
  return [
    'flow-tower — 3D tower visualizer for agentic systems',
    '',
    heading('Usage'),
    '  flow-tower <file.tower.yaml | dir> [more...] [--port 5317] [--no-open]',
    '  flow-tower <command> [options]',
    '',
    heading('Commands'),
    ...commands,
    '',
    heading('Examples'),
    '  flow-tower dev-squad                 open the example tower dev-squad',
    '  flow-tower validate dev-squad --json check it and print JSON',
    '',
    heading('Options'),
    '  -p, --port <n>   port to listen on (default 5317)',
    '      --no-open    do not open the browser',
    '      --browser    open this browser instead of the default',
    '      --hub        hub mode: a shared server (also FLOW_TOWER_HUB=1)',
    '      --host       bind address (default 127.0.0.1); not loopback needs --hub',
    '  -h, --help       show this help',
    '  -v, --version    print the version and exit',
    '',
    heading('Tower names'),
    '  Bare tower arguments, serve, validate, audit and export --pdf also take',
    '  a name (case-insensitive): an example, a library folder or a tower file.',
    '  A path that exists always wins over a name.',
    '',
    heading('Further help'),
    '  flow-tower help            the full manual',
    '  flow-tower help <command>  the page of one command',
    `  docs: ${REPO}/tree/main/docs`,
    `  issues: ${REPO}/issues`,
  ].join('\n');
}

/** The page for one table command: its group, summary, usage, examples, parameters and docs page. */
export function commandPage(name, { stream = process.stdout, env = process.env } = {}) {
  const command = COMMANDS.find((c) => c.name === name);
  const heading = headingStyle(stream, env);
  const usage = command.usage.split('\n').map((line) => (line ? `  ${line}` : line));
  const width = Math.max(0, ...command.params.map(([p]) => p.length)) + 2;
  const params = command.params.map(([p, meaning, def]) => `    ${p.padEnd(width)}${meaning}${def ? ` (default ${def})` : ''}`);
  const section = (title, lines) => (lines.length ? ['', `  ${heading(title)}`, ...lines] : []);
  return [
    heading(`flow-tower ${command.name}`),
    `  ${command.group}: ${command.summary}`,
    '',
    ...usage,
    ...section('Examples', command.examples.map((e) => `    ${e}`)),
    ...section('Parameters', params),
    '',
    `  Docs: ${REPO}/blob/main/${command.docs}`,
  ].join('\n');
}

const PLAIN = { stream: { isTTY: false }, env: {} };

/** The full plain-text manual: the overview, then every command page. The roff manual is generated from it. */
export function manual() {
  return [overview(PLAIN), ...COMMANDS.map((c) => commandPage(c.name, PLAIN))].join('\n\n');
}

/**
 * The environment for man. macOS man prints a warning before the text when no locale is set, and LC_CTYPE alone
 * does not stop it. So on darwin with LC_ALL and LANG unset or empty it adds LANG=en_US.UTF-8, and LC_CTYPE is
 * passed on as it is. Every other case gets env unchanged.
 */
export function manualEnv(env, platform) {
  const unset = (v) => v === undefined || v === '';
  if (platform !== 'darwin' || !unset(env.LC_ALL) || !unset(env.LANG)) return env;
  return { ...env, LANG: 'en_US.UTF-8' };
}

/**
 * Shows the roff manual with man on a terminal that takes it (not a pipe, TERM=dumb or Windows). False when
 * man could not run, so the caller prints the plain text instead.
 */
export function openManual(manPath, { stream = process.stdout, env = process.env, platform = process.platform } = {}) {
  if (!stream.isTTY || env.TERM === 'dumb' || platform === 'win32' || !existsSync(manPath)) return false;
  return spawnSync('man', [manPath], { stdio: 'inherit', env: manualEnv(env, platform) }).status === 0;
}

/**
 * The help text these arguments ask for, or undefined when they ask for none. `help` alone prints the full
 * manual, `help <command>` and `<command> --help` (or -h) print that command's page; other help requests print the overview.
 */
export function helpFor(args, options) {
  const [first, second] = positionalsOf(args);
  if (first === 'help') {
    if (mistypedCommand(args)) return undefined;
    if (second === undefined) return manual();
    return isCommand(second) ? commandPage(second, options) : overview(options);
  }
  if (!args.some((a) => HELP_FLAGS.includes(a))) return undefined;
  if (mistypedCommand(args)) return undefined;
  return isCommand(first) ? commandPage(first, options) : overview(options);
}
