/** The options flow-tower takes, in the shape node:util parseArgs reads. The entry point and the help both use it. */
export const OPTIONS = {
  port: { type: 'string', short: 'p', default: '5317' },
  'no-open': { type: 'boolean', default: false },
  browser: { type: 'string' },
  'no-update-check': { type: 'boolean', default: false },
  help: { type: 'boolean', short: 'h', default: false },
  version: { type: 'boolean', short: 'v', default: false },
  // Hub mode (#83): `--host` is the bind address (identity's --machine maps to host, see below).
  hub: { type: 'boolean', default: false },
  host: { type: 'string' },
  'ingest-only': { type: 'boolean', default: false },
  'allowed-host': { type: 'string', multiple: true },
  // emit
  // No default here: emit picks the local server this user folder started (#187), else 5317 (see emit).
  url: { type: 'string' },
  source: { type: 'string' },
  kind: { type: 'string' },
  agent: { type: 'string' },
  tool: { type: 'string' },
  node: { type: 'string' },
  tower: { type: 'string' },
  status: { type: 'string' },
  message: { type: 'string', short: 'm' },
  // Pairs a tool.start with its tool.end (the event API's `call` field).
  call: { type: 'string' },
  // Identity (#82): who/where/what on every event. `--machine` maps to host, `--project-name` to project:
  // `--host` is reserved for the bind address (#83) and `--project` is install-skill's boolean.
  user: { type: 'string' },
  machine: { type: 'string' },
  token: { type: 'string' },
  runtime: { type: 'string' },
  session: { type: 'string' },
  'project-name': { type: 'string' },
  json: { type: 'boolean', default: false },
  list: { type: 'boolean', default: false },
  'with-examples': { type: 'boolean', default: false },
  // export: the PDF of a tower's document (src/cli/export.ts); the options are re-appended in commands.js.
  pdf: { type: 'boolean', default: false },
  level: { type: 'string' },
  out: { type: 'string' },
  // report: the document from a model-free input (src/cli/report.ts); --drafts and --html are re-appended in commands.js.
  drafts: { type: 'string' },
  html: { type: 'string' },
  // share / unshare (#164): --name is the hub folder's name, --files adds the referenced files, --force unshares offline.
  name: { type: 'string' },
  files: { type: 'boolean', default: false },
  force: { type: 'boolean', default: false },
  project: { type: 'boolean', default: false },
  // analysis (src/cli/analysis.ts): --since and --last take their values as typed; --json is read in the table's extra.
  since: { type: 'string' },
  last: { type: 'string' },
  target: { type: 'string', default: 'claude' },
  // record claude-code (src/cli/record.ts): how the job ended; both are re-appended in commands.js with their values.
  delivered: { type: 'string' },
  failed: { type: 'string' },
  // squad init (src/cli/squad.ts): --check takes the check command; it is re-appended in commands.js with its value.
  check: { type: 'string' },
  // hooks (src/cli/hooks.ts): --dry-run writes nothing; --target, --project and --port are re-appended in commands.js.
  'dry-run': { type: 'boolean', default: false },
  all: { type: 'boolean', default: false },
};

/** `update` takes `--check` as a flag (squad init takes its command as a value), so its parse reads it as one. */
export const UPDATE_OPTIONS = { ...OPTIONS, check: { type: 'boolean', default: false } };
