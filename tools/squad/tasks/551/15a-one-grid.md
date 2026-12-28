# 551-15a: every card of the board is in the grid

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/Analysis.tsx lines 95-175, src/app/trace/board/board.css, tests/trace-charts.test.ts (the describe of AnalysisPanel).
Reuse: the class `board` and its `.card` and `.wide` rules, board.css:1-29. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Seen in the browser at 1600x900: the three cards of MoreCharts have no border and sit in one column, because Analysis.tsx draws them after the div `board`; and a half of the grid is empty beside RunsChart and beside SpeedChart, because FilesChart is wide and comes between two half cards.

1. Analysis.tsx: `<MoreCharts>` goes inside the div `board`, last; in the section Work the order is RunsChart, ToolsChart, FilesChart.
2. tests/trace-charts.test.ts: the case on the order of the headings follows, and a new case says that the heading `What was read again and again?` or `What went well, and what went wrong?` is inside the board (before `All the data` and before the end of the div).

Skills: tests
Files: src/app/trace/Analysis.tsx, tests/trace-charts.test.ts
