# 595 03: run the update after a yes

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; `bin/` is plain JavaScript, `src/` TypeScript.
Read src/cli/update.ts, src/server/update.ts, src/cli/squad.ts (how a terminal is told from a pipe).
Reuse: `updateReport`, `packageUpdateCommand`; node:readline/promises for the question.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#595): a person at a terminal updates with one command; a script or an agent never does by accident.

1. src/cli/update.ts: with a newer release, a command, stdin and stdout both terminals, and neither `--check` nor `--json`, print the report and ask `Run it now? [y/N]`. Only `y` or `yes`, any case, runs it. Any other answer, end of input included, changes nothing and exits 3.
2. A clone (`.git` in the root): before the question, refuse with exit 1 and the reason when `git status --porcelain` prints anything ("this clone has uncommitted changes: commit or stash them first") or the branch is not `main` ("this clone is on <branch>, not on main").
3. Run exactly the command shown, through the shell, with the package root as the working folder and its output on screen. Then read `version` from the package.json of the root again: command failed, exit 1 and its exit code; version unchanged, exit 1 and "the command ended but the version is still <x>"; else `updated <old> -> <new>`, and two lines: restart the open servers (`flow-tower ps` lists them), and `flow-tower squad init <project> --force` in the projects that have the squad.
4. Everything that touches the outside (ask, run, git, read the version) is a parameter with a real default, so tests need no network and no npm.
5. tests/update-cli.test.ts, append: yes, no, end of input, no terminal, `--check`, dirty clone, other branch, failed command, unchanged version, success.

Files: src/cli/update.ts, tests/update-cli.test.ts
