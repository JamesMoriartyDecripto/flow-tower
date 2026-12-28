# 551-14e: the measures of the time chart in their own file

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/board/TimeChart.tsx and tests/trace-board-time.test.ts.
Reuse: laneHeight, rowHeight, layoutOf, lastRunBefore and spendPoints of TimeChart.tsx, moved as they are. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on tests/trace-board-time.test.ts and tests/trace-one-home.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

TimeChart (board/TimeChart.tsx:71) is one function of 170 lines. It is split in small files, and what it draws does not change.

1. New src/app/trace/board/timeLayout.ts with the size constants and those five functions, plus `frameOf(width)` that gives `{ left, plot, at }` as TimeChart computes them now. TimeChart.tsx imports them.
2. tests/trace-board-time.test.ts, new cases: layoutOf for a lane of one row and one of three, with and without cost; spendPoints for no step and for two.

Skills: tests
Files: src/app/trace/board/TimeChart.tsx, src/app/trace/board/timeLayout.ts+, tests/trace-board-time.test.ts
