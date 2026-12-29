/**
 * The one list of commands the help is printed from: each command's group, its one-line summary and its usage.
 * Subcommands are named in the summary (token add|list|...), not as entries of their own.
 */
export const GROUPS = ['Serve', 'Towers', 'Agents', 'Hub', 'Setup'];

export const COMMANDS = [
  {
    name: 'serve', group: 'Serve', summary: 'serve towers in the browser (bare paths work too)',
    usage: 'usage: flow-tower <file.tower.yaml | dir> [more...] [--port 5317] [--no-open]',
  },
  {
    name: 'library', group: 'Serve', summary: 'your towers: library add|list|remove; --with-examples',
    usage: 'usage: flow-tower library add <path>... | list | remove <path>',
  },
  {
    name: 'validate', group: 'Towers', summary: 'check tower files; --json for machine output',
    usage: 'usage: flow-tower validate <file.tower.yaml | dir>... [--json]',
  },
  {
    name: 'audit', group: 'Towers', summary: 'lint towers and print findings; --json for machine output',
    usage: 'usage: flow-tower audit <file.tower.yaml | dir>... [--json]',
  },
  {
    name: 'copy', group: 'Towers', summary: 'copy an example tower into a new folder',
    usage: 'usage: flow-tower copy <example> [dest] | --list',
  },
  {
    name: 'check-example', group: 'Towers', summary: 'pre-flight an example folder before proposing it',
    usage: 'usage: flow-tower check-example <dir> [--json]',
  },
  {
    name: 'export', group: 'Towers', summary: 'a tower document as PDF (headless Chromium)',
    usage: 'usage: flow-tower export <tower file | dir> --pdf [--level 1|2|3|4] [--out <file.pdf>] [--port N]',
  },
  {
    name: 'report', group: 'Towers', summary: 'a report as PDF or HTML from a model-free input',
    usage: 'usage: flow-tower report <type> <input.yaml|json> [--source file]... [--drafts drafts.json] [--out file.pdf] [--html file.html] [--list]',
  },
  {
    name: 'emit', group: 'Agents', summary: 'send one event to the running server',
    usage: 'usage: flow-tower emit [--kind <kind>] [--source <s>] [--url <url>] [--user <u>] [--machine <m>] [--token <t>]',
  },
  {
    name: 'hooks', group: 'Agents', summary: 'wire coding agents to send events here',
    usage: 'usage: flow-tower hooks install|status|uninstall [--target claude-code|codex|pi|hermes|all] [--project] [--port N] [--dry-run]',
  },
  {
    name: 'connect', group: 'Hub', summary: 'make this machine a satellite of a hub',
    usage: 'usage: flow-tower connect <hub-url> [--token <token>] [--machine <name>] [--user <name>]\n\n'
      + 'Without --token, a tailnet hub mints one for an allowed viewer.\n'
      + 'The token is written to the user folder\'s config.json and never printed.',
  },
  {
    name: 'share', group: 'Hub', summary: 'give a tower folder to the hub',
    usage: 'usage: flow-tower share <dir> [--files] [--name <name>]\n'
      + '       flow-tower share --list\n'
      + '       flow-tower unshare <name|dir> [--force]',
  },
  {
    name: 'unshare', group: 'Hub', summary: 'take a shared folder back from the hub',
    usage: 'usage: flow-tower unshare <name|dir> [--force]',
  },
  {
    name: 'token', group: 'Hub', summary: 'per-sender hub tokens: add, list, revoke, pause, resume',
    usage: 'usage: flow-tower token add <id> | list | revoke <id> | pause <id> | resume <id>',
  },
  {
    name: 'history', group: 'Hub', summary: 'content-free usage events: export, delete, info',
    usage: 'usage: flow-tower history export [--user <u>] | delete --user <u> | info',
  },
  {
    name: 'service', group: 'Hub', summary: 'run the library as a user service',
    usage: 'usage: flow-tower service install|status|uninstall [--port N]',
  },
  {
    name: 'init', group: 'Setup', summary: 'write a starter tower file',
    usage: 'usage: flow-tower init [file]',
  },
  {
    name: 'guide', group: 'Setup', summary: 'print the procedure to generate a tower from code',
    usage: 'usage: flow-tower guide',
  },
  {
    name: 'install-skill', group: 'Setup', summary: 'install the skills for your coding agent',
    usage: 'usage: flow-tower install-skill [--target claude|codex|pi|hermes|cursor|agents] [--project]',
  },
  {
    name: 'squad', group: 'Setup', summary: 'set up and check a dev squad in a git repo',
    usage: 'usage: flow-tower squad init <dir> [--check "<command>"] [--force] | squad doctor <dir> | squad key [status]',
  },
  {
    name: 'config', group: 'Setup', summary: 'the config files in use and the effective settings',
    usage: 'usage: flow-tower config path | show',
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
