import { COMMANDS, GROUPS } from './help-table.js';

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
    '  docs/ in this checkout (docs/realtime.md for live events)',
    '  issues: https://github.com/JamesMoriartyDecripto/flow-tower/issues',
  ].join('\n');
}
