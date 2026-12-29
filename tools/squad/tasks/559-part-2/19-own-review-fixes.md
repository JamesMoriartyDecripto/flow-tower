# 559-19: what the lead's reading of part 2 found

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/pack.mjs (from line 230), tools/squad/runner-judge.mjs (lines 1 to 45), tests/squad-pack.test.ts, tests/squad-prs-e2e.test.ts (lines 100 to 130).
Start editing after reading those: they are all you need.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. runner-judge.mjs: the comment `The keep/drop rule is spelled out in the prompt...` belongs to `judgePrompt` and now sits above `droppedList`. Move it back above `judgePrompt`, unchanged.
2. pack.mjs: when the diff fits the limit but the line `Left out to fit --max-kb: ...` with every file does not, today the diff is cut. The diff is cut only when the head and the diff alone are over the limit. In the case between, the output is the head and the whole diff, with no `## Files` section, and the stderr warning is printed.
3. tests/squad-prs-e2e.test.ts: the assertion on `full files left out` checks a marker that no longer exists. It checks `Left out to fit` instead.

Test, appended to tests/squad-pack.test.ts: the smallest `--max-kb` (a decimal is accepted) that holds the head and the diff, found from a first run without `--files`, with `--files src/a.ts`: the diff is whole, there is no `[… cut` marker and no `### src/a.ts`.

Skills: tests
Files: tools/squad/pack.mjs, tools/squad/runner-judge.mjs, tests/squad-pack.test.ts, tests/squad-prs-e2e.test.ts
