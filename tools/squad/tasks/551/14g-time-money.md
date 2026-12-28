# 551-14g: the money line of the time chart in its own file

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/board/TimeChart.tsx, src/app/trace/board/timeLayout.ts and tests/trace-one-home.test.ts.
Reuse: spendPoints of timeLayout.ts, Label of Chart.tsx. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on tests/trace-board-time.test.ts and tests/trace-one-home.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

TimeChart (board/TimeChart.tsx:71) is one function of 170 lines. It is split in small files, and what it draws does not change.

1. New src/app/trace/board/TimeMoney.tsx with the money line and its two guide lines; the path is computed once and used by the area and by the line. TimeChart.tsx uses it.
2. tests/trace-one-home.test.ts: TimeChart is no longer an exception to the limit of 100 lines.

Skills: tests
Files: src/app/trace/board/TimeChart.tsx, src/app/trace/board/TimeMoney.tsx+, tests/trace-one-home.test.ts
