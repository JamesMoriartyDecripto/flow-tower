# 551-20e: the speed chart says how many models it leaves out

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an expected value changes only where this task says so).
Read src/app/trace/board/SpeedChart.tsx lines 1-45, src/app/trace/board/Head.tsx lines 12-24, tests/trace-board-models.test.ts.
Reuse: the words of the other notes of the board, `The 12 first of 20 files.` Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

The chart shows 5 models at most and does not say when there are more. Two props of a private interface have a comment, which the style rules do not keep.

1. SpeedChart.tsx: with more than 5 models the note ends with `The first 5 of 7 models.` (the real numbers). A test in tests/trace-board-models.test.ts.
2. Head.tsx: delete the two `/** … */` lines inside HeadProps.

Skills: tests
Files: src/app/trace/board/SpeedChart.tsx, src/app/trace/board/Head.tsx, tests/trace-board-models.test.ts
