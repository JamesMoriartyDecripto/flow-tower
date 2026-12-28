# 559-14: the review pack carries the whole change and the files it depends on

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/pack.mjs, tests/squad-pack.test.ts, tests/squad-pack-paths.test.ts, src/cli/squad-local.ts.
Reuse: `inRepo`, `SECRET`, `numbered`, `fileBlocks` and the diff's name list (`entries`, `kept`) of pack.mjs. No new dependency, no parser: one regular expression over the text is enough.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. New file tools/squad/pack-context.mjs, pure, no I/O. It exports `localImports(rel, text, tracked)`: `rel` is the file's path from the repo root with `/`, `text` its content, `tracked` a Set of the repo's tracked paths. It finds the relative specifiers (starting with `./` or `../`) of `from '...'`, `import '...'`, `import('...')` and `require('...')`, single or double quotes, resolves each against the folder of `rel` with `posix` from node:path, and returns the tracked paths they name, each once, in order of appearance. A specifier matches the exact path first; then the path plus `.ts`, `.tsx`, `.mts`, `.mjs`, `.js`, `.jsx`, `.cjs`; then, for one that ends in `.js`, `.jsx` or `.mjs`, the TypeScript twin (`.ts`, `.tsx`, `.mts`); then `/index` plus the same extensions. One that matches nothing is ignored.
2. pack.mjs gets the flag `--context` (no value), in the usage line and in the header comment too. With it:
   - when `--paths` is not given, the diff covers the whole change from the merge base, not only the `review` folders: git gets no path argument for the name list. The secret filter on the names stays as it is.
   - the task's files are, in this order and each once: the ones of `--files`; the changed files that still exist, smallest first; the files that those changed files import (`localImports`, one step deep, never the imports of an import), smallest first. `tracked` comes from `git ls-files -z`.
   - a file the flag adds is skipped, never an error, when `inRepo` refuses it, when it is not a regular file itself (`lstatSync`: a link is skipped) or when its text holds a NUL character. A path named in `--files` is still refused with an error, as today.
3. Over `--max-kb`, the full files are no longer dropped all together. The head and the diff go first; then each file is added while the output, with the line below, stays within the limit, and one that does not fit is skipped and the next one is tried. The files left out are named in one line at the end of the `## Files` section: `Left out to fit --max-kb: a, b`. This is the rule with and without `--context`. The marker `[full files left out to fit --max-kb; read the diff]` goes. When the diff alone is over the limit it is cut as today, and no file is added. The `trimmed to fit` warning on stderr is printed only when the diff was cut or a file was left out, as today.
4. The line over the diff says `Tests are not included` only when neither `--paths` nor `--context` is given: with them the diff can hold tests, and the reviewer must not be told otherwise. The `(git diff ...)` part stays; for the whole change it ends with `-- (the whole change)`.
5. src/cli/squad-local.ts, `RUNNER_FILES`: add `pack-context.mjs` next to `pack.mjs`.

Tests, in the new file tests/squad-pack-context.test.ts (a temporary git repo as in tests/squad-pack.test.ts, every case that spawns with a timeout), checking the printed task and not the functions inside pack.mjs:
- with `--context`, a change in src/a.ts and docs/b.md: both are in the diff and in full, and so is the unchanged src/dep.ts that a.ts imports as `./dep.js`; the file dep.ts imports is not there; no `Tests are not included`.
- a changed link to a file outside the repo, a changed `.env.example` and an untracked file a.ts imports: exit 0 and none of their contents in the task.
- with a limit that fits the diff and only the smaller of two changed files, the smaller is in full and the other is named in `Left out to fit --max-kb:`; the output is within the limit.
- `localImports`: an extension left out, a folder's index, `../`, a package name (ignored), the same file twice (once).

Skills: tests
Files: tools/squad/pack-context.mjs, tools/squad/pack.mjs, src/cli/squad-local.ts, tests/squad-pack-context.test.ts, tests/squad-pack.test.ts (optional), tests/squad-pack-paths.test.ts (optional), tests/squad-prs-e2e.test.ts (optional)
