# 595 11: the global update runs outside the folder npm replaces

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; append to the tests, never empty them.
Read src/server/update.ts lines 20-75, src/cli/update.ts (`terminalIo`, `runUpdate`), bin/skills.js (`skillsBehind`), tests/update-command.test.ts, tests/update-cli.test.ts.
Reuse: `updatePlan` and its `kind`, `homedir` (already imported in both files), `UpdateIo.run(command, cwd)`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#595, review and real trial): after a yes, `npm install -g flow-tower@latest` runs with the package root as its working folder, and npm replaces that very folder. On Linux npm's tools warn that the current directory does not exist; Windows does not let a folder in use be replaced, so the update can fail there. Also any file called `flow-tower.cmd` beside `node_modules` makes a copy global, whatever it holds.

1. src/cli/update.ts, `runUpdate`: a clone runs its command in the package root, a global install in the home folder. The same for the process itself: when the working folder of `flow-tower update` is inside the package root of a global install, it moves to the home folder before the command, through a new function of `UpdateIo`.
2. src/server/update.ts: the Windows check reads `<folder>/flow-tower.cmd` and takes it as npm's only when its text names `node_modules\flow-tower\bin\flow-tower.js`. A missing or unreadable file is not npm's.
3. bin/skills.js: the comment inside `skillsBehind` above `expectedFor` goes, and the helper gets a name that says it (`textsForCopyNamedBy` or a better one).
4. tests, appended: the folder given to `run` for a clone and for a global install; the move out of the package root, and no move from another folder; a `flow-tower.cmd` with npm's text gives `global`, one with another text gives `unknown`. The Windows fixtures that exist get npm's text.

Files: src/cli/update.ts, src/server/update.ts, bin/skills.js, tests/update-cli.test.ts, tests/update-command.test.ts
