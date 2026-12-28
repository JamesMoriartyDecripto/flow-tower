# 551-15m: the width of a letter is written once

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read the lines that a search for `6.6` and `CHAR_PX` gives in src/app/trace/board/.
Reuse: `fitText` of src/app/trace/board/Chart.tsx, which already has the number.
Verify: `run typecheck`, then `run test` on tests/trace-board.test.ts, tests/trace-board-time.test.ts, tests/trace-board-flow.test.ts and tests/trace-board-files.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

The width of a letter at the size of the charts, 6.6px, is written in Chart.tsx and again in every file that measures a text.

1. Chart.tsx exports `CHAR_PX`; every other file of the board imports it. No behaviour changes.

Skills: tests
Files: src/app/trace/board/Chart.tsx, src/app/trace/board/FlowChart.tsx, src/app/trace/board/FilesChart.tsx, src/app/trace/board/TimeChart.tsx (optional), src/app/trace/board/timeLayout.ts (optional), src/app/trace/board/TimeLanes.tsx (optional)
