# 559-30: a review reads the whole change

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; never rewrite or empty an existing test file.
Read tools/squad/pack.mjs (lines 1 to 30), tools/squad/prs.mjs (lines 285 to 300), tools/squad/runner-deps.mjs (`reviewPass`), tests/squad-runner-deps.test.ts (lines 190 to 215), tests/squad-pack.test.ts (lines 75 to 160).
Verify: `run typecheck`, then `run test` on tests/squad-pack.test.ts, tests/squad-runner-deps.test.ts and tests/squad-prs.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. pack.mjs: the default of `--max-kb` is 800, in the code, the usage text and the header line.
2. prs.mjs and runner-deps.mjs stop passing `--max-kb`: the size is written once, in pack.mjs. The output stays under the 1 MiB that `execFileSync` and `spawnSync` accept.
3. tests/squad-runner-deps.test.ts: the case that expected `200` now expects no `--max-kb` in the call.

Test, appended to tests/squad-pack.test.ts: with no `--max-kb`, a changed source file of about 300 KB passed with `--files` is in the pack in full, and the pack has no `Left out to fit` line.

Skills: tests
Files: tools/squad/pack.mjs, tools/squad/prs.mjs, tools/squad/runner-deps.mjs, tests/squad-runner-deps.test.ts, tests/squad-pack.test.ts
