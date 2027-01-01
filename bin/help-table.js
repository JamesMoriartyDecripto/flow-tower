/**
 * The one list of commands the help is printed from: each command's group, its one-line summary, its usage,
 * examples, parameters ([name, meaning, default?]) and docs page. Subcommands are named in the summary
 * (token add|list|...), not as entries of their own.
 */
export const GROUPS = ['Serve', 'Towers', 'Agents', 'Hub', 'Setup'];

export const COMMANDS = [
  {
    name: 'serve', group: 'Serve', summary: 'serve towers in the browser (bare paths work too)',
    usage: 'usage: flow-tower <file.tower.yaml | dir> [more...] [--port 5317] [--no-open]',
    examples: ['flow-tower dev-squad', 'flow-tower serve ./my.tower.yaml --port 5318 --no-open'],
    params: [
      ['--port <n>', 'port to listen on', '5317'],
      ['--no-open', 'do not open the browser'],
      ['--browser <name>', 'open this browser instead of the default'],
      ['--hub', 'hub mode: a shared server (also FLOW_TOWER_HUB=1)'],
      ['--host <addr>', 'bind address; not loopback needs --hub', '127.0.0.1'],
      ['--allowed-host <name>', 'a proxy host name the server accepts (repeatable)'],
      ['--ingest-only', 'accept events only, serve no UI'],
      ['--no-update-check', 'do not check for a newer version'],
    ],
    docs: 'docs/getting-started.md',
  },
  {
    name: 'library', group: 'Serve', summary: 'your towers: library add|list|remove; --with-examples',
    usage: 'usage: flow-tower library add <path>... | list | remove <path>',
    examples: ['flow-tower library add ./my-towers', 'flow-tower library --with-examples'],
    params: [['--with-examples', 'also list the example towers']],
    docs: 'docs/getting-started.md',
  },
  {
    name: 'ps', group: 'Serve', summary: 'list the running servers; --json for machine output',
    usage: 'usage: flow-tower ps [--json]',
    examples: ['flow-tower ps', 'flow-tower ps --json'],
    params: [['--json', 'print the servers as JSON']],
    docs: 'docs/getting-started.md',
  },
  {
    name: 'stop', group: 'Serve', summary: 'stop a running server: the only one, a port, or --all',
    usage: 'usage: flow-tower stop [<port> | --all]',
    examples: ['flow-tower stop', 'flow-tower stop 5318', 'flow-tower stop --all'],
    params: [['<port>', 'stop the server on this port'], ['--all', 'stop every recorded server']],
    docs: 'docs/getting-started.md',
  },
  {
    name: 'validate', group: 'Towers', summary: 'check tower files; --json for machine output',
    usage: 'usage: flow-tower validate <file.tower.yaml | dir>... [--json]',
    examples: ['flow-tower validate dev-squad --json', 'flow-tower validate ./my.tower.yaml'],
    params: [['--json', 'print the result as JSON']],
    docs: 'docs/schema.md',
  },
  {
    name: 'audit', group: 'Towers', summary: 'lint towers and print findings; --json for machine output',
    usage: 'usage: flow-tower audit <file.tower.yaml | dir>... [--json]',
    examples: ['flow-tower audit dev-squad', 'flow-tower audit ./my.tower.yaml --json'],
    params: [['--json', 'print the findings as JSON']],
    docs: 'docs/schema.md',
  },
  {
    name: 'copy', group: 'Towers', summary: 'copy an example tower into a new folder',
    usage: 'usage: flow-tower copy <example> [dest] | --list',
    examples: ['flow-tower copy --list', 'flow-tower copy dev-squad ./my-squad'],
    params: [['--list', 'list the example towers you can copy']],
    docs: 'docs/getting-started.md',
  },
  {
    name: 'check-example', group: 'Towers', summary: 'pre-flight an example folder before proposing it',
    usage: 'usage: flow-tower check-example <dir> [--json]',
    examples: ['flow-tower check-example ./my-example', 'flow-tower check-example ./my-example --json'],
    params: [['--json', 'print the findings as JSON']],
    docs: 'docs/best-practices.md',
  },
  {
    name: 'export', group: 'Towers', summary: 'a tower document as PDF (headless Chromium)',
    usage: 'usage: flow-tower export <tower file | dir> --pdf [--level 1|2|3|4] [--out <file.pdf>] [--port N]',
    examples: ['flow-tower export dev-squad --pdf', 'flow-tower export ./my.tower.yaml --pdf --level 3 --out tower.pdf'],
    params: [
      ['--pdf', 'write the tower document as a PDF'],
      ['--level <1-4>', 'depth of the document', '2'],
      ['--out <file.pdf>', 'the PDF file to write', 'named after the tower'],
      ['--port <n>', 'port the document server listens on'],
    ],
    docs: 'docs/reports.md',
  },
  {
    name: 'report', group: 'Towers', summary: 'a report as PDF or HTML from a model-free input',
    usage: 'usage: flow-tower report <type> <input.yaml|json> [--source file]... [--drafts drafts.json] [--out file.pdf] [--html file.html] [--list]',
    examples: ['flow-tower report --list', 'flow-tower report <type> notes.yaml --out report.pdf'],
    params: [
      ['--level <1-4>', 'depth of the document', '2'],
      ['--source <file>', 'a file the report cites (repeatable)'],
      ['--drafts <file>', 'drafts.json with the drafted text'],
      ['--out <file.pdf>', 'write the report as a PDF'],
      ['--html <file.html>', 'write the report as HTML'],
      ['--list', 'list the report types'],
    ],
    docs: 'docs/reports.md',
  },
  {
    name: 'emit', group: 'Agents', summary: 'send one event to the running server',
    usage: 'usage: flow-tower emit [--kind <kind>] [--source <s>] [--url <url>] [--user <u>] [--machine <m>] [--token <t>]',
    examples: ['flow-tower emit --kind tool.start --tool search --call 1', 'cat events.jsonl | flow-tower emit --source codex'],
    params: [
      ['--kind <kind>', 'the event kind; without it a JSON payload is read from stdin'],
      ['--source <s>', 'the agent or tool that sent the event', 'custom'],
      ['--url <url>', 'the server to post to, else the running server or 5317'],
      ['--user <u>', 'the user the event is for'],
      ['--machine <m>', 'the machine the event is from'],
      ['--token <t>', 'the token to send, else FLOW_TOWER_TOKEN or the config'],
      ['--agent <name>', 'the agent the event is about'],
      ['--tool <name>', 'the tool the event is about'],
      ['--node <id>', 'the tower node the event is about'],
      ['--tower <name>', 'the tower the event is about'],
      ['--status <s>', 'the status to show for the step'],
      ['--message, -m <text>', 'a message to show with the event'],
      ['--call <id>', 'pairs a tool start with its tool end'],
      ['--runtime <r>', 'the runtime the event came from'],
      ['--session <id>', 'the session the event belongs to'],
      ['--project-name <name>', 'the project the event belongs to'],
    ],
    docs: 'docs/realtime.md',
  },
  {
    name: 'record', group: 'Agents', summary: 'keep the runs of a tower for Trace and Analysis',
    usage: 'usage: flow-tower record claude-code|codex|pi <session.jsonl> --tower <tower> [--delivered <what> | --failed <why>] | record hermes <session id> --tower <tower> [--delivered <what> | --failed <why>] | record rows <file.json|->',
    examples: ['flow-tower record claude-code ./sessions/abc.jsonl --tower dev-squad', 'flow-tower record codex ./sessions/rollout.jsonl --tower dev-squad --delivered "the parser fix"', 'flow-tower record hermes 20261016_abc --tower dev-squad', 'cat runs.json | flow-tower record rows -'],
    params: [
      ['<session.jsonl>', 'a Claude Code, Codex or Pi session log; the Claude Code subagents beside it are read too'],
      ['<session id>', 'a Hermes session, read from the Hermes database in HERMES_HOME (default ~/.hermes)'],
      ['--tower <tower>', 'the tower the runs belong to: a path or a name'],
      ['--delivered <what>', 'the job delivered this: what it did, in a line'],
      ['--failed <why>', 'the job did not work: why, in a line'],
      ['<file.json|->', 'the rows to keep, from a file or from stdin with -'],
    ],
    docs: 'docs/trace.md',
  },
  {
    name: 'analysis', group: 'Agents', summary: 'what went well and badly in the recorded jobs of a tower',
    usage: 'usage: flow-tower analysis <tower> [--since <date>] [--last <n>] [--json]',
    examples: ['flow-tower analysis dev-squad', 'flow-tower analysis dev-squad --since 2026-10-01 --json'],
    params: [
      ['<tower>', 'the tower: a path or a name'],
      ['--since <date>', 'compare the jobs before and after this date'],
      ['--last <n>', 'the most recent jobs of each source, from 1 to 500', '20'],
      ['--json', 'print the figures as JSON'],
    ],
    docs: 'docs/trace.md',
  },
  {
    name: 'hooks', group: 'Agents', summary: 'wire coding agents to send events here',
    usage: 'usage: flow-tower hooks install|status|uninstall [--target claude-code|codex|pi|hermes|all] [--project] [--port N] [--dry-run]',
    examples: ['flow-tower hooks status', 'flow-tower hooks install --target claude-code --project', 'flow-tower hooks uninstall --dry-run'],
    params: [
      ['--target <t>', 'claude-code, codex, pi, hermes or all', 'every agent whose folder exists'],
      ['--project', 'wire the project settings, not the user settings'],
      ['--port <n>', 'port the hooks post to', 'the running library, else 5317'],
      ['--dry-run', 'print what would change and write nothing'],
    ],
    docs: 'docs/getting-started.md',
  },
  {
    name: 'connect', group: 'Hub', summary: 'make this machine a satellite of a hub',
    usage: 'usage: flow-tower connect <hub-url> [--token <token>] [--machine <name>] [--user <name>]\n\n'
      + 'Without --token, a tailnet hub mints one for an allowed viewer.\n'
      + 'The token is written to the user folder\'s config.json and never printed.',
    examples: ['flow-tower connect https://hub.tailnet.ts.net', 'flow-tower connect https://hub.tailnet.ts.net --machine laptop --user alex'],
    params: [
      ['--token <token>', 'the hub token; without it a tailnet hub mints one'],
      ['--machine <name>', 'the name this machine has on the hub'],
      ['--user <name>', 'the user the machine acts for'],
    ],
    docs: 'docs/hub-reference.md',
  },
  {
    name: 'share', group: 'Hub', summary: 'give a tower folder to the hub',
    usage: 'usage: flow-tower share <dir> [--files] [--name <name>]\n'
      + '       flow-tower share --list\n'
      + '       flow-tower unshare <name|dir> [--force]',
    examples: ['flow-tower share ./my-towers --name team', 'flow-tower share --list'],
    params: [
      ['--files', 'also share the files the towers reference'],
      ['--name <name>', 'the name the folder has on the hub'],
      ['--list', 'list the folders shared with the hub'],
    ],
    docs: 'docs/hub-reference.md',
  },
  {
    name: 'unshare', group: 'Hub', summary: 'take a shared folder back from the hub',
    usage: 'usage: flow-tower unshare <name|dir> [--force]',
    examples: ['flow-tower unshare team', 'flow-tower unshare ./my-towers --force'],
    params: [['--force', 'unshare even when the hub is offline']],
    docs: 'docs/hub-reference.md',
  },
  {
    name: 'token', group: 'Hub', summary: 'per-sender hub tokens: add, list, revoke, pause, resume',
    usage: 'usage: flow-tower token add <id> | list | revoke <id> | pause <id> | resume <id>',
    examples: ['flow-tower token add laptop', 'flow-tower token revoke laptop'],
    params: [['<id>', 'the sender the token is for']],
    docs: 'docs/hub-reference.md',
  },
  {
    name: 'history', group: 'Hub', summary: 'content-free usage events: export, delete, info',
    usage: 'usage: flow-tower history export [--user <u>] | delete --user <u> | info',
    examples: ['flow-tower history info', 'flow-tower history export --user alex'],
    params: [['--user <u>', 'only the events of this user']],
    docs: 'docs/hub-reference.md',
  },
  {
    name: 'service', group: 'Hub', summary: 'run the library as a user service',
    usage: 'usage: flow-tower service install|status|uninstall [--port N]',
    examples: ['flow-tower service install', 'flow-tower service status'],
    params: [['--port <n>', 'port the library listens on', 'the recorded library port, else 5317']],
    docs: 'docs/hub-reference.md',
  },
  {
    name: 'init', group: 'Setup', summary: 'write a starter tower file',
    usage: 'usage: flow-tower init [file]',
    examples: ['flow-tower init', 'flow-tower init my.tower.yaml'],
    params: [['[file]', 'the tower file to write', 'agent.tower.yaml']],
    docs: 'docs/generate-a-tower.md',
  },
  {
    name: 'guide', group: 'Setup', summary: 'print the procedure to generate a tower from code',
    usage: 'usage: flow-tower guide',
    examples: ['flow-tower guide'],
    params: [],
    docs: 'docs/generate-a-tower.md',
  },
  {
    name: 'install-skill', group: 'Setup', summary: 'install the skills for your coding agent',
    usage: 'usage: flow-tower install-skill [--target claude|codex|pi|hermes|cursor|agents] [--project]',
    examples: ['flow-tower install-skill --target codex', 'flow-tower install-skill --target claude --project'],
    params: [
      ['--target <t>', 'claude, codex, pi, hermes, cursor or agents', 'claude'],
      ['--project', 'install into this folder, not the user folder'],
    ],
    docs: 'docs/getting-started.md',
  },
  {
    name: 'squad', group: 'Setup', summary: 'set up and check a dev squad in a git repo',
    usage: 'usage: flow-tower squad init <dir> [--check "<command>"] [--force] | squad doctor <dir> | squad key [status]',
    examples: ['flow-tower squad init ./my-repo --check "npm test"', 'flow-tower squad doctor ./my-repo'],
    params: [
      ['--check <command>', 'the check the squad runs'],
      ['--force', 'overwrite an existing setup'],
    ],
    docs: 'docs/dev-squad-harness-trial.md',
  },
  {
    name: 'update', group: 'Setup', summary: 'update to the latest release, after a yes',
    usage: 'usage: flow-tower update [--check] [--json]\n\n'
      + 'Exit codes: 0 up to date or updated, 1 the update refused or failed, 2 the check failed, 3 a newer release (not installed).',
    examples: ['flow-tower update', 'flow-tower update --check', 'flow-tower update --json'],
    params: [
      ['--check', 'only look: never ask, never change'],
      ['--json', 'print the answer as JSON'],
    ],
    docs: 'docs/getting-started.md',
  },
  {
    name: 'version', group: 'Setup', summary: 'print the version, the same as --version',
    usage: 'usage: flow-tower version',
    examples: ['flow-tower version'],
    params: [],
    docs: 'docs/getting-started.md',
  },
  {
    name: 'help', group: 'Setup', summary: 'the full manual, or the page of one command',
    usage: 'usage: flow-tower help [command]',
    examples: ['flow-tower help', 'flow-tower help serve'],
    params: [],
    docs: 'docs/getting-started.md',
  },
  {
    name: 'config', group: 'Setup', summary: 'the config files in use and the effective settings',
    usage: 'usage: flow-tower config path | show',
    examples: ['flow-tower config show', 'flow-tower config path'],
    params: [],
    docs: 'docs/getting-started.md',
  },
];

/**
 * The usage text of one table command. `cli` replaces the leading `flow-tower` (the squad name is dynamic, see
 * cli-name.js); a function replacement keeps `$` in a path from being read as a replacement pattern.
 */
export function usageOf(name, cli = 'flow-tower') {
  const command = COMMANDS.find((c) => c.name === name);
  return command.usage.replace(/^usage: flow-tower/, () => `usage: ${cli}`);
}
