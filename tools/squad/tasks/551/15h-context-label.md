# 551-15h: the name of the largest context is off its line

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/board/ContextChart.tsx, tests/trace-board-models.test.ts.
Reuse: Label of Chart.tsx, which has an outline and an anchor. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Seen in the browser: the name of the longest run is written over the line it names, in the same colour.

1. ContextChart.tsx: the name is a Label over the end of the line, 10px above it (below it when that would go out at the top), white, with its anchor at the end when there is no room on the right. A test in tests/trace-board-models.test.ts: its y is not the y of the last point, and it stays inside the chart.

Skills: tests
Files: src/app/trace/board/ContextChart.tsx, tests/trace-board-models.test.ts
