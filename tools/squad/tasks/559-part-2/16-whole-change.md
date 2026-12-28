# 559-16: the review pack carries the whole change and the files it depends on

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/pack.mjs, tools/squad/pack-context.mjs, tests/squad-pack.test.ts, tests/squad-pack-context.test.ts.
Start editing after reading the files above: they are all you need, and no other reader of these names exists.
Reuse: `inRepo`, `SECRET`, `fileBlocks`, the diff's name list (`entries`, `kept`) and the file-by-file fit of pack.mjs; `localImports` from pack-context.mjs.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. pack.mjs gets the flag `--context` (no value), in the usage line and in the header comment too. With it:
   - when `--paths` is not given, the diff covers the whole change from the merge base, not only the `review` folders: git gets no path argument for the name list. The secret filter on the names stays as it is.
   - the task's files are, in this order and each once: the ones of `--files`; the changed files that still exist, smallest first; the files that those changed files import (`localImports`, one step deep, never the imports of an import), smallest first. `tracked` comes from `git ls-files -z`.
   - a file the flag adds is skipped, never an error, when `inRepo` refuses it, when it is not a regular file itself (`lstatSync`: a link is skipped) or when its text holds a NUL character. A path named in `--files` is still refused with an error, as today.
2. The line over the diff says `Tests are not included` only when neither `--paths` nor `--context` is given: with them the diff can hold tests, and the reviewer must not be told otherwise. The `(git diff ...)` part stays; for the whole change it ends with `-- (the whole change)`.

Tests, appended to tests/squad-pack-context.test.ts (a temporary git repo as in tests/squad-pack.test.ts, every case with a timeout), checking the printed task:
- with `--context`, a change in src/a.ts and docs/b.md: both are in the diff and in full, and so is the unchanged src/dep.ts that a.ts imports as `./dep.js`; the file dep.ts imports is not there; no `Tests are not included`.
- a changed link to a file outside the repo, a changed `.env.example` and an untracked file a.ts imports: exit 0 and none of their contents in the task.

Skills: tests
Files: tools/squad/pack.mjs, tests/squad-pack-context.test.ts
