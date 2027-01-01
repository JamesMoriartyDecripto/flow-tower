# 595 09: a path in a command works in every folder and shell

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; append to the tests, never empty them.
Read bin/skills.js, bin/cli-name.js and bin/cli-name.d.ts, src/server/update.ts lines 30-60, tests/skills-module.test.ts, tests/update-command.test.ts, the `shellPath` tests in tests/cli-hints.test.ts.
Reuse: `shellPath` and `shellQuote` (bin/cli-name.js:22-34), `skillTexts` (bin/skills.js), `namedRoot`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#595, reproduced): `skillTexts` writes the CLI path raw, so with Flow Tower in `/my projects/ft` every installed skill says `node /my projects/ft/bin/flow-tower.js …`, which does not run. `procedure` in the same file already quotes it. `fileDiffers` then mixes the raw and the quoted form, and names all eleven skills as different when only one of the two copies has a space in its path. On Windows `shellPath` uses single quotes, which cmd.exe does not read.

1. bin/cli-name.js: `shellPath(path, platform = process.platform)`. On `win32` a path that needs quotes gets double quotes, which cmd.exe, PowerShell and Git Bash all read; with a `$` or a backtick in it, it keeps the single quotes of `shellQuote`. A backslash still needs quotes. The other platforms stay as today. Update bin/cli-name.d.ts and the doc comment.
2. bin/skills.js: `skillTexts(pkgRoot, { namedRoot = pkgRoot } = {})` reads the files from `pkgRoot` and writes every path in the texts for `namedRoot`, the CLI path through `shellPath`. Rename the helper that reads the root from an installed skill so the two names do not clash. That helper also reads a quoted path, single or double, and the raw path with spaces that older versions wrote.
3. bin/skills.js, `skillsBehind`: for a skill that names another copy that still exists, compare with `skillTexts(pkgRoot, { namedRoot: <that root> })`. `fileDiffers` compares a file with a text and nothing else. Work out the texts of one other root once, not per file. A skill of an older version that holds the raw path with a space is different, since its commands do not run.
4. src/server/update.ts, `updatePlan`: on Linux and macOS a copy is `global` only when `<folder>/../bin/flow-tower`, followed with `realpathSync`, leads inside that copy. A missing or broken link is not npm's. The Windows check stays.
5. tests, appended: `shellPath` on win32 (a plain word, a path with a space, one with `$`) and unchanged on linux; the installed SKILL.md of a copy in a folder with a space holds the quoted path; `skillsBehind` names nothing for the same version in all four pairs of roots, with and without a space; it names the skills that hold the raw path with a space; a script of the user called `bin/flow-tower` beside `node_modules` gives `unknown`. The fixtures of a global copy that need it get a real link to `bin/flow-tower.js` of the copy.

Files: bin/cli-name.js, bin/cli-name.d.ts, bin/skills.js, src/server/update.ts, tests/skills-module.test.ts, tests/update-command.test.ts, tests/cli-hints.test.ts, tests/update-cli.test.ts (optional), tests/installed-words.test.ts (optional)
