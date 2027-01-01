# 595 05: what the real trials found

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; `bin/` is plain JavaScript, `src/` TypeScript.
Read src/cli/update.ts, bin/commands.js, bin/options.js, bin/flow-tower.js (the `--update` lines), bin/help-table.js, bin/cli-name.js, src/server/update.ts, scripts/gen-man.js, tests/update-cli.test.ts.
Reuse: `cliName` (bin/cli-name.js), `packageUpdateCommand`, `fakeIo` in the tests.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#595): the command was tried in a global install, a project copy and a clone. Four things are wrong, and the help still describes step 02.

1. `flow-tower update --check` in a terminal asks `Run it now?`: bin/commands.js drops `--check`. The `update` entry passes `--check` back, as it does `--json`.
2. Only a command from `packageUpdateCommand(root)` may be run. In a copy inside a project, and in an npx run, the command asks and would run `npm install flow-tower@latest` inside the package's own folder. There it prints the line `update: ...` as today, never asks, and exits 3. The project case says that the command goes in that project.
3. After a good update to a release without bin/skills.js the command crashes with ERR_MODULE_NOT_FOUND and exits 1. When that module cannot be loaded, no skills are named and the exit code stays 0. Only that error is caught, by its code.
4. The hints name `flow-tower`, which a clone may not have on PATH: use `cliName` with this copy's root for `ps`, `squad init` and `install-skill`. The skills line says `installed skills that differ from this version, in <folder>: <names>`: a copy changed by hand is not old.
5. bin/help-table.js: `update` is "update to the latest release, after a yes"; `--check` is "only look: never ask, never change"; the exit codes 0, 1, 2 and 3 are on its page. The comment above the `--update` lines in bin/flow-tower.js, and the one on `--check` in bin/commands.js, say what is true now. Then `npm run man`.
6. tests/update-cli.test.ts, append: the `update` entry of `TS_COMMANDS` gives back `--check` and `--json`; a project copy and an npx copy never ask and never run; a missing skills module leaves exit 0; any other error of that module is not hidden; `--json` carries `skills`.

Files: src/cli/update.ts, bin/commands.js, bin/flow-tower.js, bin/help-table.js, man/flow-tower.1, bin/help.js (optional), tests/update-cli.test.ts, tests/cli-help.test.ts (optional)
