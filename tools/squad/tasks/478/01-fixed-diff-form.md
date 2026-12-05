# 478-01: the squad's diffs have one form whatever the user's git config

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file: append cases, and change an existing assertion only where this task says so. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 300 lines where it already is (detect-files.mjs is above: add no more than the lines this task needs); write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line). Types: every .mjs a test imports has a sibling .d.mts declaring its exports; `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run the step's test files; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#478): `tools/squad/pack.mjs` (the `diffRaw` line, `git --literal-pathspecs diff <mergeBase> -- ...`) and the loop's `diff` tool in `tools/squad/run.mjs` (the `diff:` entry of the tools table) run `git diff` with the user's settings. With `diff.mnemonicprefix=true` the headers read `c/` and `w/` instead of `a/` and `b/`; `diff.noprefix`, `color.ui=always`, `diff.external`, a textconv driver or `diff.relative` change the output too. Reviewers then see a different format on each machine, and `tests/squad-prs-hostile.test.ts` fails on a machine with `diff.mnemonicprefix=true`.

Read tools/squad/pack.mjs, the `diff` tool in tools/squad/run.mjs, tests/squad-pack.test.ts and tests/squad-grep-tool.test.ts (how a loop tool is tested through a mocked fetch).

1. Both calls pass `--no-color --no-ext-diff --no-textconv --no-relative --src-prefix=a/ --dst-prefix=b/` to `git diff` (each flag wins over the config key it names, so no `-c` is needed). Keep `--literal-pathspecs` and the `--` in pack.mjs as they are. Do not add a shared helper: two callers.
2. Leave the `--name-only` / `--name-status` calls alone: they print no prefixes.

Tests:
- in tests/squad-pack.test.ts: a fixture repo with local config `diff.mnemonicprefix=true`, `diff.noprefix=true` and `color.ui=always` (set with `git config` in the fixture, never globally): the packed diff contains `diff --git a/src/a.ts b/src/a.ts`, `--- a/src/a.ts`, `+++ b/src/a.ts` and no ESC character (`\x1b`);
- in a new tests/squad-diff-tool.test.ts, built like tests/squad-grep-tool.test.ts: the loop's `diff` tool, run in a fixture repo with the same local config, returns `diff --git a/` headers and no `\x1b`.

Files: tools/squad/pack.mjs, tools/squad/run.mjs, tests/squad-pack.test.ts, tests/squad-diff-tool.test.ts
