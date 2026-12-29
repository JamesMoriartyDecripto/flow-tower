# 559-15: over the size limit, the pack leaves out only the files that do not fit

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/pack.mjs, tests/squad-pack.test.ts.
Start editing after reading the files above: they are all you need, and no other reader of these names exists.
Reuse: `fileBlocks`, `bytes` and `limit` in pack.mjs.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. Over `--max-kb`, the full files are no longer dropped all together. The head and the diff go first; then each file is added while the output, with the line below, stays within the limit, and one that does not fit is skipped and the next one is tried. The files left out are named in one line at the end of the `## Files` section: `Left out to fit --max-kb: a, b`. The marker `[full files left out to fit --max-kb; read the diff]` goes. When the diff alone is over the limit it is cut as today, and no file is added. The `trimmed to fit` warning on stderr is printed only when the diff was cut or a file was left out, as today.

Test, appended to tests/squad-pack.test.ts:
- with `--files` naming two files and a limit that fits the diff and only the smaller one, listed last, the smaller is in full and the other is named in `Left out to fit --max-kb:`; the output is within the limit.

Skills: tests
Files: tools/squad/pack.mjs, tests/squad-pack.test.ts
