# 551-15j: the drawings use the colours and corners of the app

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read the lines that a search for `#07162e`, `#111` and `rx=` gives in src/app/trace/board/.
Reuse: `var(--bg)` and `var(--white)` of styles.css:1-24. Search src/app/styles.css before writing a rule: Flow Tower has its own style, and this page follows it.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

A few drawings have colours written by hand and round corners, while the app has theme variables and sharp corners.

1. In src/app/trace/board/ every `#07162e` and `#111` becomes `var(--bg)`, and no rect has `rx`.
2. New tests/trace-board-style.test.ts: no file of src/app/trace/board/ has a colour written as `#` and digits, except EDIT_BLUE of FilesChart.tsx.

Skills: tests
Files: src/app/trace/board/FlowChart.tsx, src/app/trace/board/RoundsChart.tsx, src/app/trace/board/TimeLanes.tsx, src/app/trace/board/TimeChart.tsx (optional), src/app/trace/board/Chart.tsx (optional), tests/trace-board-style.test.ts+
