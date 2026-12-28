# 551-18b: a failed call with no target is not a name

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/workRows.ts, the function failedTargets, and tests/trace-work.test.ts.
Reuse: failedTargets, used by src/app/trace/board/ToolsChart.tsx. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

On a real job the note says `Failed most: test 39 times, typecheck 26 times, 14 times.`: the third has an empty target.

1. workRows.ts, failedTargets: a step whose target is empty counts under the name of its tool, with spaces for underscores (`write file`). A test in tests/trace-work.test.ts.

Skills: tests
Files: src/app/trace/workRows.ts, tests/trace-work.test.ts, src/app/trace/board/ToolsChart.tsx (optional)
