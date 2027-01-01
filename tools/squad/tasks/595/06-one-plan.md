# 595 06: one place decides the command, and it runs on Windows too

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; `bin/` is plain JavaScript, `src/` TypeScript.
Read src/server/update.ts, src/cli/update.ts, bin/cli-name.js (`shellPath`), bin/help-table.js, bin/flow-tower.js (the `--update` lines), tests/update-cli.test.ts, tests/update-command.test.ts, tests/update.test.ts.
Reuse: `updateCommand`, `packageUpdateCommand`, `isNpxCopy`, `shellPath`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#595, reviews): `updateCommandFor` in src/cli/update.ts repeats the rule of `packageUpdateCommand`. And the clone command is run with `cd '<path>'` in front: cmd.exe does not read single quotes, so on Windows that `cd` fails, and a `&` in the path would start another command. The folder is already given as `cwd`.

1. src/server/update.ts exports `updatePlan(root): { shown: string; run?: string }`, the only place that tells a clone, a global install, a project copy and an npx run apart. `shown` is the text printed today in each case. `run` is there only when this copy can be updated: `git pull && npm install` for a clone, `npm install -g flow-tower@latest` for a global install. No path is ever part of `run`. `packageUpdateCommand` gives the same answers as today, from the plan.
2. src/cli/update.ts uses the plan for the report, `--json` and the run; `updateCommandFor` goes. The command runs with the package root as `cwd`, as now.
3. When git cannot answer (not installed, or an exit code other than 0), refuse with exit 1 and `git could not read this clone: <first line of its message>`. Today the line reads `this clone is on , not on main`.
4. bin/help-table.js: exit code 0 is "up to date or updated"; then `npm run man`.
5. bin/flow-tower.js: the comment above the `--update` lines goes; the message says it.
6. Tests, append: the plan in the four cases, with a root that has a space and a `&`, and `run` never holds the root; git that fails; the run gets `run` and the root as its folder.

Files: src/server/update.ts, src/cli/update.ts, bin/help-table.js, man/flow-tower.1, bin/flow-tower.js, tests/update-cli.test.ts, tests/update-command.test.ts (optional), tests/update.test.ts (optional)
