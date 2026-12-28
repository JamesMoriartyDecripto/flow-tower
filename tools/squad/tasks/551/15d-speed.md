# 551-15d: the speed of a model with many calls

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/board/SpeedChart.tsx, tests/trace-board-models.test.ts, src/app/trace/modelCalls.ts lines 24-80.
Reuse: Label and Mark of Chart.tsx; the function `rank` of modelCalls.ts for a share of sorted values. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Seen on a job with 170 calls of one model: over DOTS_MAX the row has only a white mark with no number, while the note promises one dot for each call. The grey line of a row also starts under the end of a long model name (LEFT is 120).

1. SpeedChart.tsx: over DOTS_MAX the row draws a band from the slowest tenth to the fastest tenth of the calls (height 14, var(--dim), opacity 0.45) under the mark, and the number of the middle value under it as in the other rows. The note says `One dot for each call, or a band with eight calls in ten when they are many; the line is the middle value.` only when a row has a band.
2. The model name goes over its line: at x 8, 20px above it, so LEFT can be 24 and the plot is wider. Tests for both in tests/trace-board-models.test.ts.

Skills: tests
Files: src/app/trace/board/SpeedChart.tsx, tests/trace-board-models.test.ts, src/app/trace/modelCalls.ts (optional)
