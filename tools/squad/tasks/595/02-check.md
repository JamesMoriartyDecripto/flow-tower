# 595 02: flow-tower update looks for a release, flow-tower version

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; `bin/` is plain JavaScript, `src/` TypeScript.
Read src/server/update.ts, bin/commands.js, bin/options.js, bin/flow-tower.js, bin/help-table.js, bin/tower-resolver.js, src/cli/token.ts, src/cli/main-module.ts, scripts/gen-man.js, tests/cli-help.test.ts.
Reuse: `checkForUpdate({ current, force: true })` and `packageUpdateCommand` (src/server/update.ts), `isNpxCopy` (bin/ts-script.js), `isMainModule`. No second version check and no second list of commands.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#595): `flow-tower update` and `flow-tower version` are read as tower names (`not found: .../update`). This step only looks and tells; it never runs an update.

1. New src/cli/update.ts exports `updateReport(info, root)`, a pure function giving `{ exit, lines }`, and the command around it. Exit codes: 0 up to date; 2 when `info.error` is set, whatever the cache says (`offline`: "could not reach GitHub: check the network and try again"; `unavailable`: "GitHub did not answer the request: try again later"), never "up to date"; 3 when a newer release is there and nothing was changed.
   - Newer: the installed version, the new one, the release page, then the command of `packageUpdateCommand(root)`. With none: an npx copy says `npx flow-tower@latest`; a copy inside a project says `npm install flow-tower@latest` in that project.
   - `--json` prints one object: current, latest, newer, url, command, error (the absent ones left out), same exit codes.
   - The check runs also with FLOW_TOWER_NO_UPDATE_CHECK set: the person asked for it.
2. bin/commands.js: the `update` entry passes `--check` and `--json` back. `--check` takes a value for `squad init`: for `update` the entry point reads it as a boolean, and `squad init --check "<command>"` stays as it is.
3. `flow-tower version` prints what `--version` prints. `flow-tower --update` exits 1 with one line that names `flow-tower update`.
4. bin/help-table.js, group Setup: `update` (usage `flow-tower update [--check] [--json]`, its exit codes in the params or the summary as the table allows) and `version`; then `npm run man`.
5. New tests/update-cli.test.ts: `updateReport` for each case above; `version` equals `--version`; `--update` names `update`; `squad init --check` still takes its value. No test calls GitHub.

Files: + src/cli/update.ts, bin/commands.js, bin/flow-tower.js, bin/help-table.js, man/flow-tower.1, bin/options.js (optional), bin/help.js (optional), bin/tower-resolver.js (optional), tests/cli-help.test.ts (optional), + tests/update-cli.test.ts
