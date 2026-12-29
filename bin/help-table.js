/**
 * The one list of commands the help is printed from: each command's group and its one-line summary.
 * Subcommands are named in the summary (token add|list|...), not as entries of their own.
 */
export const GROUPS = ['Serve', 'Towers', 'Agents', 'Hub', 'Setup'];

export const COMMANDS = [
  { name: 'serve', group: 'Serve', summary: 'serve towers in the browser (bare paths work too)' },
  { name: 'library', group: 'Serve', summary: 'your towers: library add|list|remove; --with-examples' },
  { name: 'validate', group: 'Towers', summary: 'check tower files; --json for machine output' },
  { name: 'audit', group: 'Towers', summary: 'lint towers and print findings; --json for machine output' },
  { name: 'copy', group: 'Towers', summary: 'copy an example tower into a new folder' },
  { name: 'check-example', group: 'Towers', summary: 'pre-flight an example folder before proposing it' },
  { name: 'export', group: 'Towers', summary: 'a tower document as PDF (headless Chromium)' },
  { name: 'report', group: 'Towers', summary: 'a report as PDF or HTML from a model-free input' },
  { name: 'emit', group: 'Agents', summary: 'send one event to the running server' },
  { name: 'hooks', group: 'Agents', summary: 'wire coding agents to send events here' },
  { name: 'connect', group: 'Hub', summary: 'make this machine a satellite of a hub' },
  { name: 'share', group: 'Hub', summary: 'give a tower folder to the hub' },
  { name: 'unshare', group: 'Hub', summary: 'take a shared folder back from the hub' },
  { name: 'token', group: 'Hub', summary: 'per-sender hub tokens: add, list, revoke, pause, resume' },
  { name: 'history', group: 'Hub', summary: 'content-free usage events: export, delete, info' },
  { name: 'service', group: 'Hub', summary: 'run the library as a user service' },
  { name: 'init', group: 'Setup', summary: 'write a starter tower file' },
  { name: 'guide', group: 'Setup', summary: 'print the procedure to generate a tower from code' },
  { name: 'install-skill', group: 'Setup', summary: 'install the skills for your coding agent' },
  { name: 'squad', group: 'Setup', summary: 'set up and check a dev squad in a git repo' },
  { name: 'config', group: 'Setup', summary: 'the config files in use and the effective settings' },
];
