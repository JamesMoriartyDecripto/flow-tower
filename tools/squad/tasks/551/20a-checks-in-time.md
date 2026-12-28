# 551-20a: every automatic check is drawn in the time chart

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an expected value changes only where this task says so).
Read src/app/trace/board/TimeLanes.tsx lines 85-129, src/app/trace/board/TimeChart.tsx lines 25-50, tests/trace-board-time.test.ts.
Reuse: `lastRunBefore` of src/app/trace/board/timeLayout.ts, the legend list of TimeChart.tsx. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Two checks that start in the same millisecond share a React key, so one can vanish (3 cases in real records). A check with no run before it in the range in view is not drawn. A failed check is red and the key does not say so.

1. TimeLanes.tsx: the key of a check is its event id; a check with no run before it goes in the first lane.
2. TimeChart.tsx: the key says `failed check`, in the red the check is drawn with, when a check in view failed. A test in tests/trace-board-time.test.ts draws two checks with the same start before any run, one of them failed, and finds both and that word.

Skills: tests
Files: src/app/trace/board/TimeLanes.tsx, src/app/trace/board/TimeChart.tsx, tests/trace-board-time.test.ts
