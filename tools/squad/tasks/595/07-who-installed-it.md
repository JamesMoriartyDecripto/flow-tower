# 595 07: a copy is global only when npm says so

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; change in the tests only what is named here, never empty an existing test file.
Read src/server/update.ts lines 1-50, src/cli/update.ts, tests/update-command.test.ts, tests/update-cli.test.ts lines 1-100 and 185-200, tests/installed-words.test.ts lines 15-30 and 74-100.
Reuse: `updatePlan`, `updateCommand`, `GLOBAL_UPDATE`, `isNpxCopy` (bin/ts-script.js:9), `shellPath`. Nothing in the repo reads lock files or looks for npm's command yet.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#595, tried with pnpm 12): `updatePlan` calls a copy global when no package.json is beside its node_modules. In a pnpm project the real folder is `<project>/node_modules/.pnpm/flow-tower@…/node_modules/flow-tower`, and a pnpm global install is `<store>/v11/links/@/flow-tower/0.24.0/<hash>/node_modules/flow-tower`. Both are called global, so after a yes the command would run `npm install -g` and leave that copy old. Also `runUpdate` looks for `.git` a second time.

1. src/server/update.ts, `updatePlan(root)` returns `{ kind, shown?, run? }`, `kind` one of `clone`, `npx`, `project`, `global`, `unknown`, decided in this order:
   - `.git` in root: `clone`, `shown` and `run` as today.
   - `isNpxCopy(root)`: `npx`, `shown` as today.
   - `folder` is the part of root before its first `node_modules` segment (both `/` and `\` separate). No such segment: `unknown`.
   - package.json in `folder`: `project`, `shown` is `cd <folder, shellPath> && <add> flow-tower@latest`. `<add>` comes from a small table of lock files in `folder`: `pnpm-lock.yaml` gives `pnpm add`, `yarn.lock` `yarn add`, `bun.lock` and `bun.lockb` `bun add`, none of them `npm install`.
   - root is `<folder>/node_modules/flow-tower` and npm's own command is there, `<folder>/../bin/flow-tower` (Linux, macOS) or `<folder>/flow-tower.cmd` (Windows): `global`, `shown` and `run` as today. The link in bin may be looked at with `existsSync`.
   - otherwise `unknown`, with no `shown` and no `run`.
   `packageUpdateCommand` keeps its meaning: `shown` only when there is a `run`.
2. src/cli/update.ts: `runUpdate` asks the plan for `kind === 'clone'` and no longer looks for `.git`. With no `shown`, the line of the report is `update: with the package manager that installed this copy, such as pnpm add -g flow-tower@latest`, and the JSON has no `command`.
3. tests: in tests/update-command.test.ts the expectations get `kind`, the global fixtures get npm's command beside them, and new cases cover a pnpm project (the `.pnpm` path above, with pnpm-lock.yaml), the pnpm store path (unknown), a nested dependency (`<project>/node_modules/other/node_modules/flow-tower`: project), yarn.lock, bun.lock, a Windows global (`flow-tower.cmd` beside node_modules), and lib/node_modules without npm's command (unknown). In tests/update-cli.test.ts and tests/installed-words.test.ts the global fixture is a real temporary folder with npm's command beside it; one new case in update-cli: an unknown copy in a terminal is not asked, runs nothing, exits 3, prints the line above, and its JSON has no `command`.

Files: src/server/update.ts, src/cli/update.ts, tests/update-command.test.ts, tests/update-cli.test.ts, tests/installed-words.test.ts
